import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

admin.initializeApp();

const firestore = admin.firestore();
const database = admin.database();

/**
 * Cloud Function that synchronizes a user's presence status from
 * Realtime Database to their Firestore user document.
 *
 * This function is triggered whenever data is written to the path
 * `/status/{uid}` in the Realtime Database.
 */
exports.onUserStatusChanged = functions.database.ref("/status/{uid}")
  .onWrite(async (change, context) => {
    // Get the data written to RTDB
    const eventStatus = change.after.val();

    // Get a reference to the user's document in Firestore
    const userDocRef = firestore.doc(`/users/${context.params.uid}`);

    // If the status is gone (e.g., user is offline),
    // update Firestore with offline status and last seen timestamp.
    if (!eventStatus.isOnline) {
      functions.logger.log(`User ${context.params.uid} went offline.`);
      return userDocRef.update({
        isOnline: false,
        lastSeen: eventStatus.lastSeen,
      });
    }

    // If the status is online, update Firestore.
    // The `lastSeen` will be a server timestamp, handled by the client's
    // heartbeat, so we only need to sync the `isOnline` state here.
    functions.logger.log(`User ${context.params.uid} is now online.`);
    return userDocRef.update({
      isOnline: true,
    });
  });
