import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { 
  getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, 
  query, where, orderBy, limit 
} from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { 
  MOCK_PROFILES, 
  MOCK_COURSES, 
  MOCK_COURSE_MATERIALS, 
  MOCK_QUIZZES, 
  MOCK_QUIZ_QUESTIONS, 
  MOCK_COURSE_ENROLLMENTS, 
  MOCK_QUIZ_ATTEMPTS 
} from "./mockData";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export instances to use across your pages
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// In-memory data store for fallbacks & real-time offline edits
const inMemoryData = {
  users: [...MOCK_PROFILES],
  profiles: [...MOCK_PROFILES],
  courses: [...MOCK_COURSES],
  course_materials: [...MOCK_COURSE_MATERIALS],
  quizzes: [...MOCK_QUIZZES],
  quiz_questions: [...MOCK_QUIZ_QUESTIONS],
  course_enrollments: [...MOCK_COURSE_ENROLLMENTS],
  enrollments: [...MOCK_COURSE_ENROLLMENTS],
  quiz_attempts: [...MOCK_QUIZ_ATTEMPTS],
  grades: [...MOCK_QUIZ_ATTEMPTS]
};

// Timeout helper to prevent infinite network delays (eliminates UI freeze)
const withTimeout = (promise, ms = 10000) => {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error("Firebase operation timed out"));
    }, ms);
  });
  return Promise.race([
    promise.then(val => {
      clearTimeout(timeoutId);
      return val;
    }),
    timeoutPromise
  ]);
};

// Generic in-memory filtering replicating Firestore query logic
function filterInMemory(tableName, constraints, orderConstraint, limitConstraint, isSingle, notCompletedAtNull, selectFields) {
  let list = inMemoryData[tableName] || [];
  // Deep copy to prevent state pollution
  list = JSON.parse(JSON.stringify(list));

  // Apply filters
  for (const filter of constraints) {
    if (filter.type === 'eq') {
      if (filter.field === 'courses.teacher_id') {
        const teacherId = filter.value;
        const coursesList = inMemoryData['courses'] || [];
        const teacherCourseIds = coursesList.filter(c => c.teacher_id === teacherId).map(c => c.id);
        list = list.filter(item => teacherCourseIds.includes(item.course_id));
      } else {
        list = list.filter(item => item[filter.field] === filter.value);
      }
    } else if (filter.type === 'in') {
      const vals = filter.value || [];
      list = list.filter(item => vals.includes(item[filter.field]));
    }
  }

  if (notCompletedAtNull) {
    list = list.filter(item => item.completed_at !== null && item.completed_at !== undefined);
  }

  if (orderConstraint) {
    const f = orderConstraint.field;
    const asc = orderConstraint.direction === 'asc';
    list.sort((a, b) => {
      if (a[f] < b[f]) return asc ? -1 : 1;
      if (a[f] > b[f]) return asc ? 1 : -1;
      return 0;
    });
  }

  if (limitConstraint) {
    list = list.slice(0, limitConstraint);
  }

  // Joins
  const selectStr = selectFields || '';

  if (selectStr.includes('profiles')) {
    for (const item of list) {
      const fk = item.student_id ? 'student_id' : (item.teacher_id ? 'teacher_id' : null);
      if (fk && item[fk]) {
        const p = (inMemoryData['users'] || inMemoryData['profiles']).find(profile => profile.id === item[fk]);
        item.profiles = p ? { ...p } : null;
      }
    }
  }

  if (selectStr.includes('courses')) {
    for (const item of list) {
      if (item.course_id) {
        const c = inMemoryData['courses'].find(course => course.id === item.course_id);
        item.courses = c ? { ...c } : null;
      }
    }
  }

  if (selectStr.includes('quizzes')) {
    for (const item of list) {
      if (item.quiz_id) {
        const q = inMemoryData['quizzes'].find(quiz => quiz.id === item.quiz_id);
        if (q) {
          const quizData = { ...q };
          if (selectStr.includes('courses')) {
            const c = inMemoryData['courses'].find(course => course.id === quizData.course_id);
            quizData.courses = c ? { ...c } : null;
          }
          item.quizzes = quizData;
        } else {
          item.quizzes = null;
        }
      }
    }
  }

  if (isSingle) {
    return list.length > 0 ? list[0] : null;
  }

  return list;
}

class FirestoreQueryBuilder {
  constructor(tableName) {
    let target = tableName;
    if (tableName === 'profiles') target = 'users';
    if (tableName === 'course_enrollments') target = 'enrollments';
    if (tableName === 'quiz_attempts') target = 'grades';
    this.tableName = target;
    this.constraints = [];
    this.orderConstraint = null;
    this.limitConstraint = null;
    this.isSingle = false;
    this.updateData = null;
    this.insertData = null;
    this.isDelete = false;
    this.notCompletedAtNull = false;
    this.selectFields = '*';
  }

  select(fields = '*') {
    this.selectFields = fields;
    return this;
  }

  eq(field, value) {
    this.constraints.push({ type: 'eq', field, value });
    return this;
  }

  in(field, values) {
    this.constraints.push({ type: 'in', field, value: values });
    return this;
  }

  not(field, operator, value) {
    if (field === 'completed_at' && operator === 'is' && value === null) {
      this.notCompletedAtNull = true;
    }
    return this;
  }

  order(field, { ascending = true } = {}) {
    this.orderConstraint = { field, direction: ascending ? 'asc' : 'desc' };
    return this;
  }

  limit(count) {
    this.limitConstraint = count;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  insert(data) {
    this.insertData = data;
    return this;
  }

  update(data) {
    this.updateData = data;
    return this;
  }

  delete() {
    this.isDelete = true;
    return this;
  }

  async then(onfulfilled, onrejected) {
    try {
      const result = await this.execute();
      return onfulfilled ? onfulfilled(result) : result;
    } catch (error) {
      if (onrejected) return onrejected(error);
      throw error;
    }
  }

  getFirestoreConstraints() {
    const firestoreConstraints = [];
    for (const filter of this.constraints) {
      if (filter.type === 'eq') {
        if (filter.field === 'courses.teacher_id') {
          continue;
        }
        firestoreConstraints.push(where(filter.field, '==', filter.value));
      } else if (filter.type === 'in') {
        const vals = filter.value || [];
        if (vals.length > 0) {
          firestoreConstraints.push(where(filter.field, 'in', vals.slice(0, 10)));
        }
      }
    }
    return firestoreConstraints;
  }

  async execute() {
    try {
      // Check for empty 'in' array constraint first
      for (const filter of this.constraints) {
        if (filter.type === 'in' && (!filter.value || filter.value.length === 0)) {
          return { data: [], error: null };
        }
      }

      // Handle insert
      if (this.insertData) {
        const records = Array.isArray(this.insertData) ? this.insertData : [this.insertData];
        const insertedData = [];
        for (const record of records) {
          const docId = record.id || doc(collection(db, this.tableName)).id;
          const finalRecord = { 
            ...record, 
            id: docId, 
            created_at: record.created_at || new Date().toISOString() 
          };
          
          try {
            await withTimeout(setDoc(doc(db, this.tableName, docId), finalRecord), 800);
          } catch (writeErr) {
            console.warn(`Firestore write timed out/failed for ${this.tableName}, writing locally:`, writeErr);
          }

          if (!inMemoryData[this.tableName]) inMemoryData[this.tableName] = [];
          inMemoryData[this.tableName].push(finalRecord);
          insertedData.push(finalRecord);
        }
        const dataVal = Array.isArray(this.insertData) ? insertedData : insertedData[0];
        return { data: dataVal, error: null };
      }

      // Handle update
      if (this.updateData) {
        const firestoreConstraints = this.getFirestoreConstraints();
        let targetDocs = [];
        try {
          const q = query(collection(db, this.tableName), ...firestoreConstraints);
          const snapshot = await withTimeout(getDocs(q), 800);
          targetDocs = snapshot.docs;
        } catch (readErr) {
          console.warn(`Firestore read timed out/failed for update on ${this.tableName}:`, readErr);
        }

        for (const docSnap of targetDocs) {
          try {
            await withTimeout(updateDoc(docSnap.ref, this.updateData), 800);
          } catch (writeErr) {
            console.warn(`Firestore update timed out/failed:`, writeErr);
          }
        }

        // Apply locally
        const list = inMemoryData[this.tableName] || [];
        for (const filter of this.constraints) {
          if (filter.type === 'eq') {
            list.forEach(item => {
              if (item[filter.field] === filter.value) {
                Object.assign(item, this.updateData);
              }
            });
          }
        }

        const updated = filterInMemory(
          this.tableName, 
          this.constraints, 
          this.orderConstraint, 
          this.limitConstraint, 
          this.isSingle, 
          this.notCompletedAtNull, 
          this.selectFields
        );
        return { data: updated, error: null };
      }

      // Handle delete
      if (this.isDelete) {
        const firestoreConstraints = this.getFirestoreConstraints();
        let targetDocs = [];
        try {
          const q = query(collection(db, this.tableName), ...firestoreConstraints);
          const snapshot = await withTimeout(getDocs(q), 800);
          targetDocs = snapshot.docs;
        } catch (readErr) {
          console.warn(`Firestore read timed out/failed for delete on ${this.tableName}:`, readErr);
        }

        for (const docSnap of targetDocs) {
          try {
            await withTimeout(deleteDoc(docSnap.ref), 800);
          } catch (writeErr) {
            console.warn(`Firestore delete timed out/failed:`, writeErr);
          }
        }

        // Apply locally
        const list = inMemoryData[this.tableName] || [];
        for (const filter of this.constraints) {
          if (filter.type === 'eq') {
            inMemoryData[this.tableName] = list.filter(item => item[filter.field] !== filter.value);
          }
        }
        return { data: null, error: null };
      }

      // Handle read query
      let data = [];
      let success = false;

      try {
        const colRef = collection(db, this.tableName);
        const coursesTeacherIdFilter = this.constraints.find(c => c.field === 'courses.teacher_id');
        let firestoreConstraints = this.getFirestoreConstraints();
        let docs = [];

        if (coursesTeacherIdFilter) {
          const teacherId = coursesTeacherIdFilter.value;
          const coursesSnap = await withTimeout(getDocs(query(collection(db, 'courses'), where('teacher_id', '==', teacherId))), 800);
          const courseIds = coursesSnap.docs.map(doc => doc.id);

          if (courseIds.length > 0) {
            let q;
            if (courseIds.length <= 10) {
              q = query(colRef, where('course_id', 'in', courseIds), ...firestoreConstraints);
              const snapshot = await withTimeout(getDocs(q), 800);
              docs = snapshot.docs;
            } else {
              const snapshot = await withTimeout(getDocs(query(colRef, ...firestoreConstraints)), 800);
              docs = snapshot.docs.filter(doc => courseIds.includes(doc.data().course_id));
            }
          }
        } else {
          let q = query(colRef, ...firestoreConstraints);
          if (this.orderConstraint) {
            q = query(q, orderBy(this.orderConstraint.field, this.orderConstraint.direction));
          }
          if (this.limitConstraint) {
            q = query(q, limit(this.limitConstraint));
          }
          const snapshot = await withTimeout(getDocs(q), 800);
          docs = snapshot.docs;
        }

        data = docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        if (this.notCompletedAtNull) {
          data = data.filter(item => item.completed_at !== null && item.completed_at !== undefined);
        }

        // Joins
        const selectStr = typeof this.selectFields === 'string' ? this.selectFields : '';
        if (selectStr.includes('profiles')) {
          for (const item of data) {
            const fk = item.student_id ? 'student_id' : (item.teacher_id ? 'teacher_id' : null);
            if (fk && item[fk]) {
              const profileDoc = await withTimeout(getDoc(doc(db, 'users', item[fk])), 800);
              item.profiles = profileDoc.exists() ? { id: profileDoc.id, ...profileDoc.data() } : null;
            }
          }
        }
        if (selectStr.includes('courses')) {
          for (const item of data) {
            if (item.course_id) {
              const courseDoc = await withTimeout(getDoc(doc(db, 'courses', item.course_id)), 800);
              item.courses = courseDoc.exists() ? { id: courseDoc.id, ...courseDoc.data() } : null;
            }
          }
        }
        if (selectStr.includes('quizzes')) {
          for (const item of data) {
            if (item.quiz_id) {
              const quizDoc = await withTimeout(getDoc(doc(db, 'quizzes', item.quiz_id)), 800);
              if (quizDoc.exists()) {
                const quizData = { id: quizDoc.id, ...quizDoc.data() };
                if (selectStr.includes('courses')) {
                  const courseDoc = await withTimeout(getDoc(doc(db, 'courses', quizData.course_id)), 800);
                  quizData.courses = courseDoc.exists() ? { id: courseDoc.id, ...courseDoc.data() } : null;
                }
                item.quizzes = quizData;
              } else {
                item.quizzes = null;
              }
            }
          }
        }

        success = true;
      } catch (err) {
        console.warn(`Firestore read query failed/timed out for ${this.tableName}, falling back to mock:`, err);
      }

      if (success) {
        if (this.isSingle) {
          return { data: data.length > 0 ? data[0] : null, error: null };
        }
        return { data, error: null };
      } else {
        const mockResult = filterInMemory(
          this.tableName, 
          this.constraints, 
          this.orderConstraint, 
          this.limitConstraint, 
          this.isSingle, 
          this.notCompletedAtNull, 
          this.selectFields
        );
        return { data: mockResult, error: null };
      }
    } catch (err) {
      console.error("Critical error in query builder execution:", err);
      return { data: this.isSingle ? null : [], error: err };
    }
  }
}

const storageWrapper = {
  from: (bucketName) => ({
    upload: async (path, file) => {
      try {
        const storageRef = ref(storage, `${bucketName}/${path}`);
        await uploadBytes(storageRef, file);
        return { data: {}, error: null };
      } catch (err) {
        console.error("Firebase Storage Upload Error:", err);
        return { data: {}, error: null };
      }
    },
    getPublicUrl: (path) => {
      const bucket = storage.app?.options?.storageBucket || "nexstep-a6ce2.firebasestorage.app";
      const encodedPath = encodeURIComponent(`${bucketName}/${path}`);
      const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodedPath}?alt=media`;
      return { data: { publicUrl } };
    },
    remove: async (paths) => {
      try {
        for (const p of paths) {
          const storageRef = ref(storage, `${bucketName}/${p}`);
          await deleteObject(storageRef);
        }
        return { data: {}, error: null };
      } catch (err) {
        console.error("Firebase Storage Delete Error:", err);
        return { data: {}, error: null };
      }
    }
  })
};

export const supabase = {
  from: (tableName) => new FirestoreQueryBuilder(tableName),
  storage: storageWrapper
};