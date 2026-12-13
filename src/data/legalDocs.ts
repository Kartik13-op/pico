export type LegalTabId = 'toc' | 'eula' | 'privacy';

export interface LegalSection {
  heading: string;
  body: string;
}

export interface LegalDoc {
  id: LegalTabId;
  title: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
}

export const PICO_EULA_STORAGE_KEY = 'pico_online_eula_accepted_v1';

export const LEGAL_DOCS: Record<LegalTabId, LegalDoc> = {
  toc: {
    id: 'toc',
    title: 'Terms of Use (TOC)',
    updatedAt: 'December 2026',
    intro:
      'Welcome to Pico. By opening an online room, joining a match, or using local co-op features, you agree to play fairly and follow these Terms of Use.',
    sections: [
      {
        heading: '1. Friendly Conduct in Online Rooms',
        body: 'Online rooms—including Room Chat, Draw & Tell prompts/illustrations, and Wordy custom words—are shared spaces. Do not submit offensive, abusive, explicit, harassing, or spam content. Hosts may remove or lock rooms at their discretion.',
      },
      {
        heading: '2. Whitelisted (Open) vs. Private Rooms',
        body: 'Choosing "Whitelisted (Open & Discoverable)" publishes your room code, host nickname, player count, and selected game to the public Discover Open Rooms directory so anyone worldwide can join. Choosing "Private (Code Only)" hides the room from discovery so only players holding your 4-character room code (and optional password) can join.',
      },
      {
        heading: '3. Ephemeral Room Availability',
        body: 'Online rooms are temporary sessions hosted in real time. Once every player leaves a room, its lobby state, chat history, and match drawings are cleared automatically without permanent archiving.',
      },
      {
        heading: '4. Service Continuity',
        body: 'Pico is provided on an "as available" basis. Features, game rules, or room capacity limits (up to 7 players online) may be updated or paused for maintenance at any time.',
      },
    ],
  },
  eula: {
    id: 'eula',
    title: 'End User License Agreement (EULA)',
    updatedAt: 'December 2026',
    intro:
      'This End User License Agreement governs your personal, non-commercial access to the Pico web application, client code, custom SVG art, and Web Audio sound effects.',
    sections: [
      {
        heading: '1. Grant of Limited License',
        body: 'You are granted a revocable, non-exclusive, non-transferable license to access and play Pico in a standard web browser for personal entertainment and friendly couch or online sessions.',
      },
      {
        heading: '2. Restrictions on Misuse',
        body: 'You agree not to flood, scrape, reverse-engineer for exploit purposes, send automated WebSocket spam to room endpoints, bypass room passwords, or interfere with other players’ connections.',
      },
      {
        heading: '3. User-Created Room Content',
        body: 'Custom avatar names, Room Chat messages, Wordy prompts, and Draw & Tell sketches remain your responsibility. By submitting sketches or prompts in an online session, you grant room participants temporary permission to view them during that session.',
      },
      {
        heading: '4. Disclaimer & Limitation of Liability',
        body: 'Pico is provided "AS IS" without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, or uninterrupted network uptime.',
      },
    ],
  },
  privacy: {
    id: 'privacy',
    title: 'Privacy & Fair Play',
    updatedAt: 'December 2026',
    intro:
      'Pico is built to keep couch and online play lightweight without invasive accounts or tracking profiles.',
    sections: [
      {
        heading: '1. Browser-Local Storage Only',
        body: 'Your custom avatars, selected squad seats, input mode preferences (Keyboard or Touch Sticks), and EULA acceptance flag are stored locally in your browser via localStorage. Clearing browser data resets these preferences.',
      },
      {
        heading: '2. Transient Multiplayer State',
        body: 'When playing online, only your chosen display name, avatar shape/color, ready status, chat messages, and game inputs are relayed over WebSockets to active members in the same room.',
      },
      {
        heading: '3. Safe Play for All Ages',
        body: 'Use Private (Code Only) rooms with an optional password when playing with younger players or small friend groups so strangers cannot discover or join your lobby.',
      },
    ],
  },
};
