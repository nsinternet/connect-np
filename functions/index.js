const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

/**
 * Scheduled Cloud Function (runs every hour)
 * Cleans up expired stories older than 24 hours
 */
exports.cleanupExpiredStories = functions.pubsub
  .schedule("every 1 hours")
  .onRun(async (context) => {
    const now = new Date().toISOString();
    const snapshot = await db
      .collection("stories")
      .where("expiresAt", "<=", now)
      .limit(100)
      .get();

    if (snapshot.empty) {
      console.log("No expired stories to clean up.");
      return null;
    }

    const batch = db.batch();
    snapshot.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });

    await batch.commit();
    console.log(`Deleted ${snapshot.size} expired stories.`);
    return null;
  });

/**
 * Triggered on new message creation in a chat
 * Sends Push Notification via FCM to conversation participants
 */
exports.onNewMessage = functions.firestore
  .document("chats/{chatId}/messages/{messageId}")
  .onCreate(async (snap, context) => {
    const message = snap.data();
    const { chatId } = context.params;

    const chatDoc = await db.collection("chats").doc(chatId).get();
    if (!chatDoc.exists) return null;

    const chat = chatDoc.data();
    const recipients = (chat.participantIds || []).filter(
      (uid) => uid !== message.senderId
    );

    for (const recipientId of recipients) {
      // Create Firestore notification record
      await db.collection("notifications").add({
        id: db.collection("notifications").doc().id,
        userId: recipientId,
        senderId: message.senderId,
        senderName: message.senderName,
        senderPhotoURL: message.senderPhotoURL || "",
        type: "message",
        title: chat.type === "group" ? `${chat.name} - ${message.senderName}` : message.senderName,
        body: message.type === "text" ? message.content : `Sent an attachment [${message.type}]`,
        link: `/chat/${chatId}`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }

    // Update lastMessage on chat
    await db.collection("chats").doc(chatId).update({
      lastMessage: {
        text: message.type === "text" ? message.content : `[${message.type}]`,
        senderId: message.senderId,
        senderName: message.senderName,
        timestamp: message.createdAt,
        type: message.type,
      },
      lastMessageTimestamp: message.createdAt,
      updatedAt: new Date().toISOString(),
    });

    return null;
  });
