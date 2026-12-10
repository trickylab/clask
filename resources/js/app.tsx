import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';
import { configureEcho } from '@laravel/echo-react';

// Production serves Reverb on the page's own origin (caddy proxies /app/*); dev sets VITE_REVERB_* to reach :8080.
const env = import.meta.env;
configureEcho({
    broadcaster: 'reverb',
    namespace: false,
    key: document.querySelector<HTMLMetaElement>('meta[name=reverb-key]')?.content,
    wsHost: env.VITE_REVERB_HOST ?? location.hostname,
    wsPort: Number(env.VITE_REVERB_PORT ?? (location.port || 80)),
    wssPort: Number(env.VITE_REVERB_PORT ?? (location.port || 443)),
    forceTLS: (env.VITE_REVERB_SCHEME ?? location.protocol.slice(0, -1)) === 'https',
});

void createInertiaApp({
    serverHead: true,
    progress: {
        color: '#F53003',
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
