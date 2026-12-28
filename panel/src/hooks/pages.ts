import { atom, useSetAtom } from 'jotai';
import { atomEffect } from 'jotai-effect'
import { globalStatusAtom } from './status';
import { playerCountAtom } from './playerlist';
import { FxMonitorHealth } from '@shared/enums';

/** Served from panel static roots; do not use Vite ?url imports (broken tab icon in prod/dev). */
const faviconUrls = {
    default: './favicon_default.svg',
    online: './favicon_online.svg',
    partial: './favicon_partial.svg',
    offline: './favicon_offline.svg',
} as const;


/**
 * This atom is used to change the key of the main page error boundry, which also resets the router 
 * as a side effect. This is used to reset the page that errored as well as resetting the current 
 * page when the user clicks on the active menu link.
 */
export const contentRefreshKeyAtom = atom(0);

//Hook to refresh content
export const useContentRefresh = () => {
    const setContentRefreshKey = useSetAtom(contentRefreshKeyAtom);
    return () => setContentRefreshKey(Math.random());
};

/**
 * This atom describes if the main page is in error state or not.
 * When the page is in error, clicking on any menu link will reset the error boundry and router,
 * therefore also resetting the page that errored.
 */
export const pageErrorStatusAtom = atom(false);



/**
 * Page title management
 */
const DEFAULT_TITLE = 'txAdmin';
const faviconEl = document.getElementById('favicon') as HTMLLinkElement | null;
const pageTitleAtom = atom(DEFAULT_TITLE);

const setFaviconForHealth = (health: FxMonitorHealth | undefined) => {
    if (!faviconEl) return;
    if (health === FxMonitorHealth.ONLINE) {
        faviconEl.href = faviconUrls.online;
    } else if (health === FxMonitorHealth.PARTIAL) {
        faviconEl.href = faviconUrls.partial;
    } else if (health === FxMonitorHealth.OFFLINE) {
        faviconEl.href = faviconUrls.offline;
    } else {
        faviconEl.href = faviconUrls.default;
    }
};

export const useSetPageTitle = () => {
    const setPageTitle = useSetAtom(pageTitleAtom);
    return (title?: string) => {
        if (title) {
            setPageTitle(title);
        } else {
            // probably logout, pageTitleWatcher is not watching!
            setPageTitle(DEFAULT_TITLE);
            document.title = DEFAULT_TITLE;
            if (faviconEl) faviconEl.href = faviconUrls.default;
        }
    };
}

export const pageTitleWatcher: ReturnType<typeof atomEffect> = atomEffect((get, set) => {
    const pageTitle = get(pageTitleAtom);
    const globalStatus = get(globalStatusAtom);
    const playerCount = get(playerCountAtom);
    const isWebInterface = window.txConsts.isWebInterface;

    if (!globalStatus) {
        setFaviconForHealth(undefined);
        if (isWebInterface) document.title = DEFAULT_TITLE;
    } else {
        setFaviconForHealth(globalStatus.server.health);
        if (isWebInterface) {
            document.title = `(${playerCount}) ${globalStatus.server.name} · ${pageTitle}`;
        }
    }
});
