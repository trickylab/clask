export interface Message {
    id: number;
    channelId: number;
    userId: number;
    userName: string;
    body: string;
    editedAt: string | null;
    createdAt: string;
    parentId: number | null;
    reactions: Reaction[];
    replyCount: number;
    lastReplyAt: string | null;
}

export interface Reaction {
    emoji: string;
    userIds: number[];
}

export interface Channel {
    id: number;
    name: string;
    topic: string | null;
    is_private: boolean;
}

export interface Member {
    id: number;
    name: string;
    role?: string;
}

export type Shared = {
    user: { id: number; name: string };
    workspace: string | null;
    isAdmin: boolean;
    emoji: string[];
    members: Member[];
    channels: { id: number; name: string; isPrivate: boolean }[];
    status: string | null;
    unread: Record<number, { count: number; mentions: number }>;
};
