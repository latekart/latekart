
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  addDoc, 
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getMessaging, getToken, onMessage } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging.js";

const firebaseConfig = {
  apiKey: "AIzaSyB2IfeLUS4Lxq2xlgQurpqCsiGwkHBijkQ",
  authDomain: "latekart-7dc7b.firebaseapp.com",
  projectId: "latekart-7dc7b",
  storageBucket: "latekart-7dc7b.firebasestorage.app",
  messagingSenderId: "1096442205260",
  appId: "1:1096442205260:web:2eb0c5f7838c47953dd0e9",
  measurementId: "G-N19GFYLJ9R"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const messaging = getMessaging(app);

export { 
  collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  onSnapshot, query, where, orderBy, addDoc, serverTimestamp, writeBatch,
  getToken, onMessage
};
