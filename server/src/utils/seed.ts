import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { Budget } from '../models/Budget';
import { Category } from '../models/Category';
import { FinancialGoal } from '../models/FinancialGoal';
import { Notification } from '../models/Notification';
import { RecurringPayment } from '../models/RecurringPayment';
import { PaymentMethod, Transaction, TransactionType } from '../models/Transaction';
import { User } from '../models/User';
import { seedDefaultCategoriesForUser } from '../services/category.service';
import { evaluateBudgetAlertsForCategory } from '../services/budget.service';
import { buildTransactionFingerprint } from '../services/transaction.service';
import { rupeesToPaise } from './money';

async function seedDemoData() {
  await connectDatabase();

  const demoEmail = 'demo@pennypilot.in';
  const existingUser = await User.findOne({ email: demoEmail });

  if (existingUser) {
    await Promise.all([
      Transaction.deleteMany({ userId: existingUser._id }),
      Budget.deleteMany({ userId: existingUser._id }),
      FinancialGoal.deleteMany({ userId: existingUser._id }),
      RecurringPayment.deleteMany({ userId: existingUser._id }),
      Notification.deleteMany({ userId: existingUser._id }),
      Category.deleteMany({ userId: existingUser._id })
    ]);
    await existingUser.deleteOne();
  }

  const passwordHash = await bcrypt.hash('DemoPass@123', 12);
  const user = await User.create({
    name: 'Aarav Sharma',
    email: demoEmail,
    passwordHash,
    currency: 'INR',
    monthlyIncomeTargetPaise: rupeesToPaise(95000),
    themePreference: 'light'
  });

  const categories = await seedDefaultCategoriesForUser(user._id);
  const catMap = new Map<string, mongoose.Types.ObjectId>(
    categories.map((c) => [`${c.type}:${c.name}`, c._id])
  );

  const now = new Date();
  const curYear = now.getUTCFullYear();
  const curMonth = now.getUTCMonth() + 1;
  const curDay = now.getUTCDate();

  const makeDate = (monthOffset: number, day: number) => {
    const d = new Date(Date.UTC(curYear, curMonth - 1 + monthOffset, 1, 10, 0, 0));
    const maxDay = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)
    ).getUTCDate();
    d.setUTCDate(Math.min(day, maxDay));
    return d;
  };

  // Seed 4 months of realistic cashflow history (-3, -2, -1, 0)
  const txSeeds: Array<{
    monthOffset: number;
    day: number;
    type: TransactionType;
    category: string;
    title: string;
    description: string;
    amount: number;
    paymentMethod: PaymentMethod;
    isRecurring?: boolean;
  }> = [];

  for (const offset of [-3, -2, -1, 0]) {
    const isCurrent = offset === 0;
    txSeeds.push(
      {
        monthOffset: offset,
        day: 1,
        type: 'income',
        category: 'Salary',
        title: 'Monthly Tech Salary',
        description: 'Direct bank deposit',
        amount: 85000,
        paymentMethod: 'bank_transfer',
        isRecurring: true
      },
      {
        monthOffset: offset,
        day: 2,
        type: 'expense',
        category: 'Rent',
        title: 'Apartment Monthly Rent',
        description: '2BHK HSR Layout',
        amount: 22000,
        paymentMethod: 'bank_transfer',
        isRecurring: true
      },
      {
        monthOffset: offset,
        day: 4,
        type: 'expense',
        category: 'Utilities',
        title: 'Fiber Broadband & Electricity',
        description: 'ACT Fibernet + BESCOM',
        amount: 3150,
        paymentMethod: 'upi',
        isRecurring: true
      }
    );

    if (!isCurrent || curDay >= 6) {
      txSeeds.push({
        monthOffset: offset,
        day: 6,
        type: 'expense',
        category: 'Food',
        title: 'Weekly Groceries & Fresh Produce',
        description: 'BigBasket & local market',
        amount: 4250 + Math.abs(offset) * 320,
        paymentMethod: 'upi'
      });
    }

    if (!isCurrent || curDay >= 9) {
      txSeeds.push({
        monthOffset: offset,
        day: 9,
        type: 'expense',
        category: 'Transport',
        title: 'Metro Pass & Cab Commute',
        description: 'Namma Metro + Uber',
        amount: 2450 + Math.abs(offset) * 180,
        paymentMethod: 'upi'
      });
    }

    if (!isCurrent || curDay >= 12) {
      txSeeds.push({
        monthOffset: offset,
        day: 12,
        type: 'income',
        category: 'Freelance',
        title: 'UI Architecture Consulting',
        description: 'Milestone payout',
        amount: offset === -1 ? 18500 : 12000,
        paymentMethod: 'bank_transfer'
      });
    }

    if (!isCurrent || curDay >= 14) {
      txSeeds.push(
        {
          monthOffset: offset,
          day: 14,
          type: 'expense',
          category: 'Food',
          title: 'Team Lunch & Weekend Dining',
          description: 'Restaurants and coffee',
          amount: 3890,
          paymentMethod: 'card'
        },
        {
          monthOffset: offset,
          day: 14,
          type: 'expense',
          category: 'Entertainment',
          title: 'Streaming & Movie Night',
          description: 'OTT subscriptions & IMAX tickets',
          amount: 1650,
          paymentMethod: 'card'
        }
      );
    }

    if (!isCurrent) {
      txSeeds.push(
        {
          monthOffset: offset,
          day: 18,
          type: 'expense',
          category: 'Shopping',
          title: 'Apparel & Home Essentials',
          description: 'Myntra & Amazon',
          amount: 5400,
          paymentMethod: 'card'
        },
        {
          monthOffset: offset,
          day: 22,
          type: 'expense',
          category: 'Healthcare',
          title: 'Pharmacy & Preventive Checkup',
          description: 'Apollo Pharmacy',
          amount: 1950,
          paymentMethod: 'upi'
        },
        {
          monthOffset: offset,
          day: 25,
          type: 'expense',
          category: 'Education',
          title: 'Technical Books & Cloud Lab',
          description: 'O’Reilly + AWS lab credits',
          amount: 2100,
          paymentMethod: 'card'
        }
      );
    }
  }

  const txDocs = txSeeds.map((item) => {
    const date = makeDate(item.monthOffset, item.day);
    const amountPaise = rupeesToPaise(item.amount);
    const categoryId = catMap.get(`${item.type}:${item.category}`)!;
    return {
      userId: user._id,
      type: item.type,
      amountPaise,
      categoryId,
      title: item.title,
      description: item.description,
      paymentMethod: item.paymentMethod,
      date,
      isRecurring: Boolean(item.isRecurring),
      dedupFingerprint: buildTransactionFingerprint({
        userId: user._id.toString(),
        date,
        type: item.type,
        amountPaise,
        title: item.title
      })
    };
  });

  await Transaction.insertMany(txDocs);

  // Current month budgets
  const budgetSeeds = [
    { category: 'Food', limit: 9500, threshold: 80 },
    { category: 'Transport', limit: 4000, threshold: 80 },
    { category: 'Shopping', limit: 6000, threshold: 80 },
    { category: 'Entertainment', limit: 2500, threshold: 75 },
    { category: 'Utilities', limit: 3500, threshold: 85 }
  ];

  for (const b of budgetSeeds) {
    const categoryId = catMap.get(`expense:${b.category}`)!;
    await Budget.create({
      userId: user._id,
      categoryId,
      month: curMonth,
      year: curYear,
      limitPaise: rupeesToPaise(b.limit),
      alertThresholdPercent: b.threshold
    });
    await evaluateBudgetAlertsForCategory(user._id, categoryId, curYear, curMonth);
  }

  // Financial goals
  await FinancialGoal.insertMany([
    {
      userId: user._id,
      title: '6-Month Emergency Fund',
      category: 'emergency_fund',
      targetAmountPaise: rupeesToPaise(300000),
      savedAmountPaise: rupeesToPaise(185000),
      targetDate: makeDate(6, 1),
      status: 'active',
      contributions: [
        {
          amountPaise: rupeesToPaise(150000),
          note: 'Existing FD reserve',
          date: makeDate(-2, 5)
        },
        {
          amountPaise: rupeesToPaise(35000),
          note: 'Monthly transfer',
          date: makeDate(-1, 5)
        }
      ]
    },
    {
      userId: user._id,
      title: 'Workstation Laptop Upgrade',
      category: 'laptop',
      targetAmountPaise: rupeesToPaise(145000),
      savedAmountPaise: rupeesToPaise(92000),
      targetDate: makeDate(3, 15),
      status: 'active',
      contributions: [
        {
          amountPaise: rupeesToPaise(92000),
          note: 'Freelance savings allocation',
          date: makeDate(-1, 15)
        }
      ]
    },
    {
      userId: user._id,
      title: 'Ladakh Bike & Road Trip',
      category: 'travel',
      targetAmountPaise: rupeesToPaise(65000),
      savedAmountPaise: rupeesToPaise(41000),
      targetDate: makeDate(4, 10),
      status: 'active',
      contributions: [
        {
          amountPaise: rupeesToPaise(41000),
          note: 'Travel jar',
          date: makeDate(-1, 20)
        }
      ]
    }
  ]);

  // Upcoming recurring payments
  const nextMonthDate = (day: number) => {
    const candidate = makeDate(0, day);
    if (candidate.getTime() < now.getTime()) {
      return makeDate(1, day);
    }
    return candidate;
  };

  await RecurringPayment.insertMany([
    {
      userId: user._id,
      title: 'Apartment Monthly Rent',
      kind: 'rent',
      type: 'expense',
      amountPaise: rupeesToPaise(22000),
      categoryId: catMap.get('expense:Rent')!,
      paymentMethod: 'bank_transfer',
      frequency: 'monthly',
      startDate: makeDate(-3, 2),
      nextDueDate: nextMonthDate(2),
      lastPaidDate: makeDate(0, 2),
      reminderDaysBefore: 5,
      isActive: true
    },
    {
      userId: user._id,
      title: 'Home Broadband & Cloud Storage',
      kind: 'subscription',
      type: 'expense',
      amountPaise: rupeesToPaise(1499),
      categoryId: catMap.get('expense:Utilities')!,
      paymentMethod: 'upi',
      frequency: 'monthly',
      startDate: makeDate(-3, 20),
      nextDueDate: makeDate(0, Math.min(28, curDay + 2)),
      lastPaidDate: makeDate(-1, 20),
      reminderDaysBefore: 5,
      isActive: true
    },
    {
      userId: user._id,
      title: 'Health & Term Insurance EMI',
      kind: 'emi',
      type: 'expense',
      amountPaise: rupeesToPaise(4500),
      categoryId: catMap.get('expense:Healthcare')!,
      paymentMethod: 'bank_transfer',
      frequency: 'monthly',
      startDate: makeDate(-3, 24),
      nextDueDate: makeDate(0, Math.min(28, curDay + 4)),
      lastPaidDate: makeDate(-1, 24),
      reminderDaysBefore: 5,
      isActive: true
    },
    {
      userId: user._id,
      title: 'Monthly Tech Salary',
      kind: 'income',
      type: 'income',
      amountPaise: rupeesToPaise(85000),
      categoryId: catMap.get('income:Salary')!,
      paymentMethod: 'bank_transfer',
      frequency: 'monthly',
      startDate: makeDate(-3, 1),
      nextDueDate: makeDate(1, 1),
      lastPaidDate: makeDate(0, 1),
      reminderDaysBefore: 3,
      isActive: true
    }
  ]);

  console.log('Seeded PennyPilot demo account:');
  console.log('  Email:    demo@pennypilot.in');
  console.log('  Password: DemoPass@123');
}

seedDemoData()
  .then(async () => {
    await disconnectDatabase();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('Seed failed:', err);
    await disconnectDatabase();
    process.exit(1);
  });
