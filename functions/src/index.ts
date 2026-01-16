import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

admin.initializeApp();

const db = admin.firestore();

// Function to increment unread count for conversation messages
export const onNewConversationMessage = functions.firestore
  .document("/conversations/{conversationId}/messages/{messageId}")
  .onCreate(async (snapshot, context) => {
    const { conversationId } = context.params;
    const message = snapshot.data();

    if (!message) {
      return null;
    }

    const senderId = message.senderId;

    // Get conversation members
    const convoRef = db.doc(`conversations/${conversationId}`);
    const convoDoc = await convoRef.get();
    const convoData = convoDoc.data();

    if (!convoData || !convoData.members) {
      console.log("Conversation or members not found");
      return null;
    }

    // Find the other member (recipient)
    const recipientId = convoData.members.find((id: string) => id !== senderId);

    if (!recipientId) {
        console.log("Recipient not found");
        return null;
    }
    
    // Increment unread count for the recipient
    const userRef = db.doc(`users/${recipientId}`);
    const increment = admin.firestore.FieldValue.increment(1);

    try {
        await userRef.set({
            unreadCounts: {
                [conversationId]: increment,
            },
        }, { merge: true });
        console.log(`Incremented unread count for user ${recipientId} in chat ${conversationId}`);
    } catch (error) {
        console.error("Error incrementing unread count:", error);
    }
    
    return null;
  });

// Function to increment unread counts for group messages
export const onNewGroupMessage = functions.firestore
  .document("/groups/{groupId}/messages/{messageId}")
  .onCreate(async (snapshot, context) => {
    const { groupId } = context.params;
    const message = snapshot.data();

    if (!message) {
      return null;
    }

    const senderId = message.senderId;

    // Get group members
    const groupRef = db.doc(`groups/${groupId}`);
    const groupDoc = await groupRef.get();
    const groupData = groupDoc.data();

    if (!groupData || !groupData.members) {
      console.log("Group or members not found");
      return null;
    }

    const members: string[] = groupData.members;

    // Increment count for all members except the sender
    const batch = db.batch();
    const increment = admin.firestore.FieldValue.increment(1);

    members.forEach((memberId) => {
      if (memberId !== senderId) {
        const userRef = db.doc(`users/${memberId}`);
        batch.set(userRef, {
            unreadCounts: {
                [groupId]: increment,
            },
        }, { merge: true });
      }
    });

    try {
        await batch.commit();
        console.log(`Incremented unread counts for group ${groupId}`);
    } catch (error) {
        console.error("Error incrementing group unread counts:", error);
    }

    return null;
  });
