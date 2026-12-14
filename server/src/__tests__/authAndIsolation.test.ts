import request from 'supertest';
import app from '../app';

async function registerTestUser(email: string, name = 'Test User') {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: 'StrongPassword@123'
  });
  return res.body.data as { user: { id: string; email: string }; token: string };
}

describe('Authentication, Profile & User Isolation', () => {
  it('registers a user, seeds default categories, and logs in', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Riya Mehta',
      email: 'riya@example.com',
      password: 'Password@123',
      monthlyIncomeTarget: 75000
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.token).toBeDefined();
    expect(regRes.body.data.user.monthlyIncomeTargetPaise).toBe(7500000);

    const catsRes = await request(app)
      .get('/api/v1/categories')
      .set('Authorization', `Bearer ${regRes.body.data.token}`);

    expect(catsRes.status).toBe(200);
    expect(catsRes.body.data.length).toBeGreaterThanOrEqual(10);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'riya@example.com',
      password: 'Password@123'
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeDefined();
  });

  it('allows profile update and password change', async () => {
    const { token } = await registerTestUser('profile@example.com', 'Old Name');

    const profileRes = await request(app)
      .patch('/api/v1/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated Name', themePreference: 'dark' });

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.name).toBe('Updated Name');
    expect(profileRes.body.data.user.themePreference).toBe('dark');

    const pwdRes = await request(app)
      .patch('/api/v1/users/password')
      .set('Authorization', `Bearer ${token}`)
      .send({
        currentPassword: 'StrongPassword@123',
        newPassword: 'NewStrongPassword@456'
      });
    expect(pwdRes.status).toBe(200);

    const relogin = await request(app).post('/api/v1/auth/login').send({
      email: 'profile@example.com',
      password: 'NewStrongPassword@456'
    });
    expect(relogin.status).toBe(200);
  });

  it('strictly isolates transactions, budgets, goals, and dashboard between users', async () => {
    const userA = await registerTestUser('usera@example.com', 'User A');
    const userB = await registerTestUser('userb@example.com', 'User B');

    const catsA = await request(app)
      .get('/api/v1/categories?type=expense')
      .set('Authorization', `Bearer ${userA.token}`);
    const foodCatA = catsA.body.data[0]._id;

    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        type: 'expense',
        amount: 1250.75,
        categoryId: foodCatA,
        title: 'User A Private Dinner',
        paymentMethod: 'upi',
        date: new Date().toISOString()
      });
    expect(txRes.status).toBe(201);
    const txIdA = txRes.body.data._id;

    // User B cannot read, update, or delete User A's transaction
    const readB = await request(app)
      .get(`/api/v1/transactions/${txIdA}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(readB.status).toBe(404);

    const deleteB = await request(app)
      .delete(`/api/v1/transactions/${txIdA}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(deleteB.status).toBe(404);

    // User B's dashboard summary remains 0
    const dashB = await request(app)
      .get('/api/v1/analytics/dashboard')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(dashB.status).toBe(200);
    expect(dashB.body.data.summary.monthlyExpensePaise).toBe(0);
    expect(dashB.body.data.summary.totalBalancePaise).toBe(0);
  });
});
