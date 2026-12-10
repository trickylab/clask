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
