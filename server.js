
const admin = require('firebase-admin');
const express = require('express');
const { MongoClient } = require('mongodb');
const app = express();

app.use(express.json());

// Initialize Firebase Admin
// Download your service account key from Firebase Console -> Project Settings -> Service Accounts
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// MongoDB Setup
const uri = "YOUR_MONGODB_CONNECTION_STRING";
const client = new MongoClient(uri);

async function notifyAdmin(messageText) {
  try {
    await client.connect();
    const database = client.db('latekart');
    const settings = database.collection('settings');
    
    // Retrieve admin tokens stored in MongoDB
    // You should sync tokens from Firestore to MongoDB or just use Firestore here.
    // For this demonstration, we query the 'adminTokens' document.
    const adminConfig = await settings.findOne({ name: 'adminTokens' });
    const tokens = adminConfig ? adminConfig.tokens : [];

    if (tokens.length === 0) return;

    const message = {
      notification: {
        title: 'New Order Received',
        body: 'A customer has placed a new order on LateKart.',
      },
      tokens: tokens,
    };

    const response = await admin.messaging().sendMulticast(message);
    console.log('Successfully sent message:', response);
  } catch (error) {
    console.error('Error sending notification:', error);
  }
}

app.post('/api/notify-admin', async (req, res) => {
  await notifyAdmin(req.body.message);
  res.status(200).send({ success: true });
});

app.listen(3000, () => {
  console.log('Notification server running on port 3000');
});
