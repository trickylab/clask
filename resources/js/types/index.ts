export interface Message {
    id: number;
    channelId: number;
    userId: number;
    userName: string;
    body: string;
    editedAt: string | null;
    createdAt: string;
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
    members: Member[];
    channels: { id: number; name: string; isPrivate: boolean }[];
    status: string | null;
};
