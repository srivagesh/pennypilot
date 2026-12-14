import request from 'supertest';
import app from '../app';
import { rupeesToPaise } from '../utils/money';

async function setupUser() {
  const reg = await request(app).post('/api/v1/auth/register').send({
    name: 'Kiran Verma',
    email: 'kiran@example.com',
    password: 'Password@123'
  });
  const token = reg.body.data.token as string;
  const cats = await request(app)
    .get('/api/v1/categories')
    .set('Authorization', `Bearer ${token}`);
  return {
    token,
    categories: cats.body.data as Array<{ _id: string; name: string; type: string }>
  };
}

describe('PennyPilot Core Financial Workflows', () => {
  it('performs decimal-safe rupees-to-paise conversions', () => {
    expect(rupeesToPaise(0.1) + rupeesToPaise(0.2)).toBe(30);
    expect(rupeesToPaise('1,499.95')).toBe(149995);
    expect(() => rupeesToPaise('10.123')).toThrow();
  });

  it('creates transactions, evaluates budget alerts, and returns dashboard + analytics', async () => {
    const { token, categories } = await setupUser();
    const salaryCat = categories.find((c) => c.name === 'Salary')!;
    const foodCat = categories.find((c) => c.name === 'Food')!;

    const now = new Date();
    const month = now.getUTCMonth() + 1;
    const year = now.getUTCFullYear();

    // Set Food budget of ₹1000
    const budgetRes = await request(app)
      .post('/api/v1/budgets')
      .set('Authorization', `Bearer ${token}`)
      .send({
        categoryId: foodCat._id,
        month,
        year,
        limit: 1000,
        alertThresholdPercent: 80
      });
    expect(budgetRes.status).toBe(201);

    // Add ₹5000 income & ₹900 Food expense (90% -> triggers warning)
    await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'income',
        amount: 5000,
        categoryId: salaryCat._id,
        title: 'Stipend',
        paymentMethod: 'bank_transfer',
        date: now.toISOString()
      });

    await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'expense',
        amount: 900,
        categoryId: foodCat._id,
        title: 'Groceries',
        paymentMethod: 'upi',
        date: now.toISOString()
      });

    const budgets = await request(app)
      .get(`/api/v1/budgets?month=${month}&year=${year}`)
      .set('Authorization', `Bearer ${token}`);
    expect(budgets.status).toBe(200);
    expect(budgets.body.data[0].utilizationPercent).toBe(90);
    expect(budgets.body.data[0].status).toBe('warning');

    const notifications = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);
    expect(
      notifications.body.data.items.some(
        (n: { type: string }) => n.type === 'budget_warning'
      )
    ).toBe(true);

    const dash = await request(app)
      .get('/api/v1/analytics/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.summary.monthlyIncomePaise).toBe(500000);
    expect(dash.body.data.summary.monthlyExpensePaise).toBe(90000);
    expect(dash.body.data.summary.monthlySavingsPaise).toBe(410000);
    expect(dash.body.data.summary.savingsRatePercent).toBe(82);

    const reports = await request(app)
      .get('/api/v1/analytics/reports?period=monthly')
      .set('Authorization', `Bearer ${token}`);
    expect(reports.status).toBe(200);
    expect(reports.body.data.highestSpendingCategories[0].categoryName).toBe('Food');
  });

  it('tracks goal contributions, recurring payments, and cashflow forecast', async () => {
    const { token, categories } = await setupUser();
    const rentCat = categories.find((c) => c.name === 'Rent')!;

    // Goal creation & contribution to 100%
    const goalRes = await request(app)
      .post('/api/v1/goals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Emergency Fund',
        category: 'emergency_fund',
        targetAmount: 10000,
        savedAmount: 4000
      });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.data.id;

    const contribRes = await request(app)
      .post(`/api/v1/goals/${goalId}/contribute`)
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 6000, note: 'Bonus transfer' });
    expect(contribRes.status).toBe(200);
    expect(contribRes.body.data.progressPercent).toBe(100);
    expect(contribRes.body.data.status).toBe('completed');

    // Recurring payment + record payment
    const today = new Date();
    const recRes = await request(app)
      .post('/api/v1/recurring')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Monthly Rent',
        kind: 'rent',
        type: 'expense',
        amount: 15000,
        categoryId: rentCat._id,
        paymentMethod: 'bank_transfer',
        frequency: 'monthly',
        startDate: today.toISOString()
      });
    expect(recRes.status).toBe(201);
    const recId = recRes.body.data.id;

    // Forecast before recording rent should flag shortage risk since balance is 0 and ₹15,000 bill is due
    const forecastRes = await request(app)
      .get('/api/v1/forecast/cashflow')
      .set('Authorization', `Bearer ${token}`);
    expect(forecastRes.status).toBe(200);
    expect(forecastRes.body.data.isProjection).toBe(true);
    expect(forecastRes.body.data.shortageAlert.hasRisk).toBe(true);

    const paidRes = await request(app)
      .post(`/api/v1/recurring/${recId}/record-payment`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(paidRes.status).toBe(201);
    expect(paidRes.body.data.transaction.isRecurring).toBe(true);

    const historyRes = await request(app)
      .get(`/api/v1/recurring/${recId}/history`)
      .set('Authorization', `Bearer ${token}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.length).toBe(1);
  });

  it('validates CSV imports, detects duplicates, and exports formula-safe CSV', async () => {
    const { token } = await setupUser();

    const csvPayload = [
      'date,type,title,category,amount,paymentMethod,description',
      '2026-12-01,expense,=SUM(1+1) Coffee,Food,250.50,upi,Morning brew',
      '2026-12-01,expense,=SUM(1+1) Coffee,Food,250.50,upi,Duplicate row',
      'bad-date,expense,Broken Row,Food,-10,upi,Invalid'
    ].join('\n');

    const previewRes = await request(app)
      .post('/api/v1/import-export/csv/preview')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from(csvPayload, 'utf-8'), 'test.csv');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.validCount).toBe(1);
    expect(previewRes.body.data.duplicateCount).toBe(1);
    expect(previewRes.body.data.invalidCount).toBe(1);

    const validRows = previewRes.body.data.rows
      .filter((r: { status: string }) => r.status === 'valid')
      .map((r: { normalized: unknown }) => r.normalized);

    const commitRes = await request(app)
      .post('/api/v1/import-export/csv/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ rows: validRows, skipDuplicates: true });
    expect(commitRes.status).toBe(201);
    expect(commitRes.body.data.importedCount).toBe(1);

    // Export escapes leading '=' formula character
    const exportRes = await request(app)
      .get('/api/v1/import-export/transactions.csv')
      .set('Authorization', `Bearer ${token}`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain("'=SUM(1+1) Coffee");
  });
});
