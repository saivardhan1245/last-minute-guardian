import { db } from "./firebase";
import { 
  collection, 
  doc, 
  getDocs, 
  getDoc,
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where 
} from "firebase/firestore";
import { Deadline, CalendarEvent, Gamification } from "../types";
import { DEFAULT_DEADLINES, DEFAULT_EVENTS, DEFAULT_GAMIFICATION } from "../data";

// Collection names
const DEADLINES_COL = "deadlines";
const EVENTS_COL = "events";
const USERS_COL = "users";

export async function getUserGamification(userId: string): Promise<Gamification> {
  const userRef = doc(db, USERS_COL, userId);
  const userSnap = await getDoc(userRef);
  if (userSnap.exists() && userSnap.data().gamification) {
    return userSnap.data().gamification as Gamification;
  } else {
    // Seed and return
    await setDoc(userRef, { gamification: DEFAULT_GAMIFICATION }, { merge: true });
    return DEFAULT_GAMIFICATION;
  }
}

export async function updateUserGamification(userId: string, gamification: Gamification): Promise<void> {
  const userRef = doc(db, USERS_COL, userId);
  await setDoc(userRef, { gamification }, { merge: true });
}

export async function getUserDeadlines(userId: string): Promise<Deadline[]> {
  const q = query(collection(db, DEADLINES_COL), where("userId", "==", userId));
  const querySnapshot = await getDocs(q);
  const deadlines: Deadline[] = [];
  querySnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    deadlines.push({
      id: docSnap.id,
      title: data.title || "",
      category: data.category || "assignment",
      priority: data.priority || "medium",
      dueDate: data.dueDate || "",
      timeRemainingText: data.timeRemainingText || "",
      riskScore: typeof data.riskScore === "number" ? data.riskScore : 50,
      status: data.status || "MEDIUM",
      reason: data.reason || "",
      outcomeA: data.outcomeA || "",
      outcomeB: data.outcomeB || "",
      subtasks: data.subtasks || [],
      isCustom: data.isCustom || false
    });
  });

  return deadlines;
}

export async function addDeadline(userId: string, deadline: Omit<Deadline, "id"> & { id?: string }): Promise<string> {
  const colRef = collection(db, DEADLINES_COL);
  const docRef = await addDoc(colRef, {
    ...deadline,
    userId
  });
  return docRef.id;
}

export async function updateDeadline(userId: string, deadlineId: string, updates: Partial<Deadline>): Promise<void> {
  const docRef = doc(db, DEADLINES_COL, deadlineId);
  await updateDoc(docRef, updates);
}

export async function deleteDeadline(userId: string, deadlineId: string): Promise<void> {
  const docRef = doc(db, DEADLINES_COL, deadlineId);
  await deleteDoc(docRef);
}

export async function getUserEvents(userId: string): Promise<CalendarEvent[]> {
  const q = query(collection(db, EVENTS_COL), where("userId", "==", userId));
  const querySnapshot = await getDocs(q);
  const events: CalendarEvent[] = [];
  querySnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    events.push({
      id: docSnap.id,
      title: data.title || "",
      startTime: data.startTime || "",
      endTime: data.endTime || "",
      isGuardianBlock: data.isGuardianBlock || false,
      date: data.date || "",
      completed: data.completed || false,
      completedAt: data.completedAt || ""
    });
  });

  return events;
}

export async function addEvent(userId: string, event: Omit<CalendarEvent, "id"> & { id?: string }): Promise<string> {
  const colRef = collection(db, EVENTS_COL);
  const docRef = await addDoc(colRef, {
    ...event,
    userId
  });
  return docRef.id;
}

export async function updateEvent(userId: string, eventId: string, updates: Partial<CalendarEvent>): Promise<void> {
  const docRef = doc(db, EVENTS_COL, eventId);
  await updateDoc(docRef, updates);
}

export async function deleteEvent(userId: string, eventId: string): Promise<void> {
  const docRef = doc(db, EVENTS_COL, eventId);
  await deleteDoc(docRef);
}

export async function setAllUserEvents(userId: string, events: CalendarEvent[]): Promise<void> {
  // Clear existing
  const q = query(collection(db, EVENTS_COL), where("userId", "==", userId));
  const querySnapshot = await getDocs(q);
  for (const docSnap of querySnapshot.docs) {
    await deleteDoc(docSnap.ref);
  }
  // Add new
  for (const ev of events) {
    await addEvent(userId, ev);
  }
}

export async function wipeAllUserData(userId: string): Promise<void> {
  // Delete all deadlines
  const deadlinesQ = query(collection(db, DEADLINES_COL), where("userId", "==", userId));
  const deadlinesSnapshot = await getDocs(deadlinesQ);
  for (const docSnap of deadlinesSnapshot.docs) {
    await deleteDoc(docSnap.ref);
  }

  // Delete all events
  const eventsQ = query(collection(db, EVENTS_COL), where("userId", "==", userId));
  const eventsSnapshot = await getDocs(eventsQ);
  for (const docSnap of eventsSnapshot.docs) {
    await deleteDoc(docSnap.ref);
  }

  // Reset gamification details in user doc
  const userRef = doc(db, USERS_COL, userId);
  await setDoc(userRef, { gamification: DEFAULT_GAMIFICATION }, { merge: true });
}
