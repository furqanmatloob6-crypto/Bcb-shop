import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type Bill,
  type Customer,
  type DailyRates,
  DEFAULT_RATE_VALUES,
  type ExpenseCategory,
  getTodayDateKey,
  type LedgerTransaction,
  LIMITS,
  MEAT_CATEGORY_IDS,
  type MeatCategory,
  normalizeDailyRates,
  type PaymentMethod,
  type RateValues,
  sanitizeIdSegment,
  type UserProfile,
  type WastageReason,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number.isFinite(val) ? val : min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export async function ensureShopBootstrap(
  uid: string,
  email: string,
  displayName?: string | null
): Promise<{ profile: UserProfile; rates: DailyRates }> {
  const userPath = `users/${uid}`;
  const ratePath = `users/${uid}/rates/today`;
  try {
    const userRef = doc(db, 'users', uid);
    const rateRef = doc(db, 'users', uid, 'rates', 'today');
    const [userSnap, rateSnap] = await Promise.all([getDoc(userRef), getDoc(rateRef)]);

    let profile: UserProfile;
    if (userSnap.exists()) {
      profile = userSnap.data() as UserProfile;
    } else {
      const defaultShopName = 'THE BCB SHOP';
      const payload = {
        ownerId: uid,
        shopName: clampStr(defaultShopName, LIMITS.MAX_SHOP_NAME),
        email: clampStr(email, 160),
        phone: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      profile = {
        ownerId: uid,
        shopName: payload.shopName,
        email: payload.email,
        phone: '',
      };
    }

    let rates: DailyRates;
    if (rateSnap.exists()) {
      rates = normalizeDailyRates(rateSnap.data() as Partial<DailyRates>, uid);
    } else {
      const ratePayload = {
        ownerId: uid,
        ...DEFAULT_RATE_VALUES,
        updatedAt: serverTimestamp(),
      };
      await setDoc(rateRef, ratePayload);
      rates = normalizeDailyRates(DEFAULT_RATE_VALUES, uid);
    }

    return { profile, rates };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} | ${ratePath}`);
  }
}

export async function updateShopProfile(
  uid: string,
  shopName: string,
  phone: string
): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = clampStr(shopName, LIMITS.MAX_SHOP_NAME);
  const cleanPhone = clampStr(phone, LIMITS.MAX_PHONE);
  if (!cleanName) throw new Error('دکان کا نام درج کرنا ضروری ہے');
  if (!LIMITS.PHONE_REGEX.test(cleanPhone)) throw new Error('درست فون نمبر درج کریں');
  try {
    await updateDoc(doc(db, 'users', uid), {
      shopName: cleanName,
      phone: cleanPhone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDailyRates(
  uid: string,
  next: RateValues
): Promise<void> {
  const path = `users/${uid}/rates/today`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    for (const id of MEAT_CATEGORY_IDS) {
      payload[id] = clampNum(next[id], 0, LIMITS.MAX_RATE);
    }
    await updateDoc(doc(db, 'users', uid, 'rates', 'today'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createBill(
  uid: string,
  input: {
    category: MeatCategory | string;
    weightGrams: number;
    ratePerKg: number;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    customerId?: string;
    customerName?: string;
    note?: string;
  }
): Promise<Bill> {
  const billId = `bill_${sanitizeIdSegment()}`;
  const dateKey = getTodayDateKey();
  const weightGrams = clampNum(input.weightGrams, 1, LIMITS.MAX_BILL_WEIGHT_GRAMS);
  const ratePerKg = clampNum(input.ratePerKg, 1, LIMITS.MAX_RATE);
  const totalAmount = clampNum(input.totalAmount, 1, LIMITS.MAX_AMOUNT);
  const note = clampStr(input.note ?? '', LIMITS.MAX_NOTE);

  const isCredit = input.paymentMethod === 'credit';
  const customerId = isCredit ? clampStr(input.customerId ?? '', LIMITS.MAX_ID) : '';
  const customerName = isCredit ? clampStr(input.customerName ?? '', LIMITS.MAX_NAME) : '';

  if (isCredit && (!customerId || !customerName)) {
    throw new Error('ادھار بل کے لیے گاہک منتخب کریں');
  }

  const billPath = `users/${uid}/bills/${billId}`;
  try {
    const batch = writeBatch(db);
    const billRef = doc(db, 'users', uid, 'bills', billId);
    const billPayload = {
      ownerId: uid,
      category: input.category,
      weightGrams,
      ratePerKg,
      totalAmount,
      paymentMethod: input.paymentMethod,
      customerId,
      customerName,
      dateKey,
      note,
      createdAt: serverTimestamp(),
    };
    batch.set(billRef, billPayload);

    if (isCredit) {
      const custRef = doc(db, 'users', uid, 'customers', customerId);
      batch.update(custRef, {
        balance: increment(totalAmount),
        totalCreditGiven: increment(totalAmount),
        updatedAt: serverTimestamp(),
      });
      const txId = `tx_${sanitizeIdSegment()}`;
      const txRef = doc(db, 'users', uid, 'customers', customerId, 'transactions', txId);
      batch.set(txRef, {
        ownerId: uid,
        customerId,
        type: 'credit',
        amount: totalAmount,
        billId,
        note: note || `ادھار بل (${dateKey})`,
        dateKey,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      id: billId,
      ownerId: uid,
      category: input.category,
      weightGrams,
      ratePerKg,
      totalAmount,
      paymentMethod: input.paymentMethod,
      customerId,
      customerName,
      dateKey,
      note,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, billPath);
  }
}

export async function deleteBill(uid: string, billId: string): Promise<void> {
  const path = `users/${uid}/bills/${billId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bills', billId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCustomer(
  uid: string,
  input: { name: string; phone: string; openingBalance?: number }
): Promise<Customer> {
  const customerId = `cust_${sanitizeIdSegment()}`;
  const name = clampStr(input.name, LIMITS.MAX_NAME);
  const phone = clampStr(input.phone, LIMITS.MAX_PHONE);
  const openingBalance = clampNum(input.openingBalance ?? 0, 0, LIMITS.MAX_BALANCE);
  if (!name) throw new Error('گاہک کا نام درج کریں');
  if (!LIMITS.PHONE_REGEX.test(phone)) throw new Error('درست موبائل نمبر درج کریں (مثال: 03001234567)');

  const path = `users/${uid}/customers/${customerId}`;
  try {
    const batch = writeBatch(db);
    const custRef = doc(db, 'users', uid, 'customers', customerId);
    batch.set(custRef, {
      ownerId: uid,
      name,
      phone,
      balance: openingBalance,
      totalCreditGiven: openingBalance,
      totalPaid: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (openingBalance > 0) {
      const txId = `tx_${sanitizeIdSegment()}`;
      const txRef = doc(db, 'users', uid, 'customers', customerId, 'transactions', txId);
      batch.set(txRef, {
        ownerId: uid,
        customerId,
        type: 'credit',
        amount: openingBalance,
        billId: '',
        note: 'سابقہ بقایا کھاتہ',
        dateKey: getTodayDateKey(),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return {
      id: customerId,
      ownerId: uid,
      name,
      phone,
      balance: openingBalance,
      totalCreditGiven: openingBalance,
      totalPaid: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function receiveCustomerPayment(
  uid: string,
  customer: Customer,
  amountRaw: number,
  noteRaw?: string
): Promise<void> {
  const amount = clampNum(amountRaw, 1, customer.balance);
  if (amount <= 0 || customer.balance <= 0) {
    throw new Error('وصولی کی درست رقم درج کریں');
  }
  const note = clampStr(noteRaw ?? '', LIMITS.MAX_NOTE) || 'نقد وصولی';
  const dateKey = getTodayDateKey();
  const path = `users/${uid}/customers/${customer.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'customers', customer.id), {
      balance: increment(-amount),
      totalPaid: increment(amount),
      updatedAt: serverTimestamp(),
    });
    const txId = `tx_${sanitizeIdSegment()}`;
    batch.set(doc(db, 'users', uid, 'customers', customer.id, 'transactions', txId), {
      ownerId: uid,
      customerId: customer.id,
      type: 'payment',
      amount,
      billId: '',
      note,
      dateKey,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCustomerTransactions(
  uid: string,
  customerId: string
): Promise<LedgerTransaction[]> {
  const path = `users/${uid}/customers/${customerId}/transactions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'customers', customerId, 'transactions'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerTransaction, 'id'>) }))
      .sort((a, b) => {
        const at = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
        const bt = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
        return bt - at;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCustomer(uid: string, customerId: string): Promise<void> {
  const path = `users/${uid}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customers', customerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createStockPurchase(
  uid: string,
  input: {
    category: MeatCategory;
    supplierName: string;
    weightGrams: number;
    ratePerKg: number;
    note?: string;
  }
): Promise<void> {
  const id = `pur_${sanitizeIdSegment()}`;
  const supplierName = clampStr(input.supplierName, LIMITS.MAX_NAME);
  if (!supplierName) throw new Error('منڈی یا سپلائر کا نام درج کریں');
  const weightGrams = clampNum(input.weightGrams, 1, LIMITS.MAX_PURCHASE_WEIGHT_GRAMS);
  const ratePerKg = clampNum(input.ratePerKg, 1, LIMITS.MAX_RATE);
  const totalCost = clampNum((weightGrams / 1000) * ratePerKg, 1, LIMITS.MAX_BALANCE);
  const note = clampStr(input.note ?? '', LIMITS.MAX_NOTE);
  const path = `users/${uid}/purchases/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'purchases', id), {
      ownerId: uid,
      category: input.category,
      supplierName,
      weightGrams,
      ratePerKg,
      totalCost,
      dateKey: getTodayDateKey(),
      note,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStockPurchase(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/purchases/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'purchases', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createWastageRecord(
  uid: string,
  input: {
    category: MeatCategory;
    reason: WastageReason;
    weightGrams: number;
    estimatedLoss: number;
    note?: string;
  }
): Promise<void> {
  const id = `wst_${sanitizeIdSegment()}`;
  const weightGrams = clampNum(input.weightGrams, 1, LIMITS.MAX_BILL_WEIGHT_GRAMS);
  const estimatedLoss = clampNum(input.estimatedLoss, 0, LIMITS.MAX_AMOUNT);
  const note = clampStr(input.note ?? '', LIMITS.MAX_NOTE);
  const path = `users/${uid}/wastages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'wastages', id), {
      ownerId: uid,
      category: input.category,
      reason: input.reason,
      weightGrams,
      estimatedLoss,
      dateKey: getTodayDateKey(),
      note,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWastageRecord(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/wastages/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wastages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createExpenseRecord(
  uid: string,
  input: {
    category: ExpenseCategory;
    title: string;
    amount: number;
    note?: string;
  }
): Promise<void> {
  const id = `exp_${sanitizeIdSegment()}`;
  const title = clampStr(input.title, LIMITS.MAX_NAME);
  if (!title) throw new Error('خرچے کی تفصیل درج کریں');
  const amount = clampNum(input.amount, 1, LIMITS.MAX_AMOUNT);
  const note = clampStr(input.note ?? '', LIMITS.MAX_NOTE);
  const path = `users/${uid}/expenses/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'expenses', id), {
      ownerId: uid,
      category: input.category,
      title,
      amount,
      dateKey: getTodayDateKey(),
      note,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExpenseRecord(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/** Explicit user-triggered demo seeding (strictly <= 10 documents total). */
export async function seedSampleShopData(uid: string): Promise<void> {
  const today = getTodayDateKey();
  const path = `users/${uid}/batch-seed`;
  try {
    const batch = writeBatch(db);

    const cust1 = `cust_seed_1`;
    const cust2 = `cust_seed_2`;
    const cust3 = `cust_seed_3`;

    batch.set(doc(db, 'users', uid, 'customers', cust1), {
      ownerId: uid,
      name: 'محمد عمران (ہوٹل والے)',
      phone: '03004123456',
      balance: 6800,
      totalCreditGiven: 12800,
      totalPaid: 6000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'customers', cust2), {
      ownerId: uid,
      name: 'حاجی طارق محمود',
      phone: '03217654321',
      balance: 3400,
      totalCreditGiven: 5400,
      totalPaid: 2000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'customers', cust3), {
      ownerId: uid,
      name: 'سلمان احمد (بریانی شاپ)',
      phone: '03339876543',
      balance: 1950,
      totalCreditGiven: 4950,
      totalPaid: 3000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'bills', 'bill_seed_1'), {
      ownerId: uid,
      category: 'chicken',
      weightGrams: 2500,
      ratePerKg: 620,
      totalAmount: 1550,
      paymentMethod: 'cash',
      customerId: '',
      customerName: '',
      dateKey: today,
      note: 'نقد فروخت',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'bills', 'bill_seed_2'), {
      ownerId: uid,
      category: 'boneless',
      weightGrams: 1500,
      ratePerKg: 980,
      totalAmount: 1470,
      paymentMethod: 'cash',
      customerId: '',
      customerName: '',
      dateKey: today,
      note: '',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'bills', 'bill_seed_3'), {
      ownerId: uid,
      category: 'qeema',
      weightGrams: 1000,
      ratePerKg: 850,
      totalAmount: 850,
      paymentMethod: 'credit',
      customerId: cust1,
      customerName: 'محمد عمران (ہوٹل والے)',
      dateKey: today,
      note: 'صبح کا آرڈر',
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'purchases', 'pur_seed_1'), {
      ownerId: uid,
      category: 'chicken',
      supplierName: 'لاہور پولٹری منڈی',
      weightGrams: 6000,
      ratePerKg: 510,
      totalCost: 3060,
      dateKey: today,
      note: 'صبح کی تازہ گاڑی',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'wastages', 'wst_seed_1'), {
      ownerId: uid,
      category: 'chicken',
      reason: 'cleaning',
      weightGrams: 650,
      estimatedLoss: 330,
      dateKey: today,
      note: 'صفائی کے دوران چربی اور پر',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'expenses', 'exp_seed_1'), {
      ownerId: uid,
      category: 'electricity',
      title: 'بجلی بل / جنریٹر',
      amount: 350,
      dateKey: today,
      note: 'جنریٹر فیول',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'expenses', 'exp_seed_2'), {
      ownerId: uid,
      category: 'bags',
      title: 'شاپنگ بیگ پیکٹ',
      amount: 450,
      dateKey: today,
      note: 'درمیانے شاپر',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
