# **App Name**: Nexus Chat

## Core Features:

- User Authentication: Enable Google and email authentication using Firebase Auth.
- Firestore Setup: Initialize Firestore in production mode to store chat data and user profiles.
- Firebase Storage Integration: Configure Firebase Storage for storing user-uploaded media (images, videos, etc.).
- User Profile Creation: Allow users to create and manage their profiles, including avatar, status, and other information. All profiles stored on Firestore.
- Real-time Presence: Display user online/offline status using Firestore.
- Basic Chat UI: Develop a clean and intuitive chat interface with message input, display, and basic formatting.

## Style Guidelines:

- Primary color: #075E54 (WhatsApp Green) to convey trust and stability.
- Secondary color: #128C7E (Dark WhatsApp Green) for calls to action and important elements.
- Background color: #E0F2F1 (Light Green) for the chat background to provide a clean and familiar feel.
- Accent color: #25D366 (Bright WhatsApp Green) for highlights and interactive elements.
- Body font: 'Segoe UI', 'Roboto', 'Helvetica Neue', sans-serif, for readability and cross-platform consistency. Note: currently only Google Fonts are supported.
- Clean, card-based layout for message display, intuitive user controls for composing messages, clear separation between message bubbles for easy readability.
- Simple, clear icons for common actions like sending messages, adding attachments, and managing user settings, consistent with WhatsApp's design language.
- Subtle animations for new messages, typing indicators, and online status changes to provide real-time feedback without being distracting.