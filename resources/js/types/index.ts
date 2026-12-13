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
    attachments: Attachment[];
    replyCount: number;
    lastReplyAt: string | null;
}

export interface Attachment {
    id: number;
    name: string;
    size: number;
    contentType: string;
    isImage: boolean;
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
    is_dm: boolean;
}

export interface Member {
    id: number;
    name: string;
    role?: string;
}

export interface Dm {
    id: number;
    name: string;
    userId: number;
    userName: string;
}

export type Shared = {
    user: { id: number; name: string };
    workspace: string | null;
    isAdmin: boolean;
    workspaceId: number | null;
    dms: Dm[];
    emoji: string[];
    members: Member[];
    channels: { id: number; name: string; isPrivate: boolean; isMember: boolean }[];
    status: string | null;
    unread: Record<number, { count: number; mentions: number }>;
};
