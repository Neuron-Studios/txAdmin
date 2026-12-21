export type Launcher = 'fivem' | 'vmp';

let serverLauncher: Launcher | undefined;

export const setServerLauncher = (value: unknown) => {
    if (value === 'fivem' || value === 'vmp') serverLauncher = value;
};

export const getLauncher = (): Launcher =>
    serverLauncher ?? (GetConvar('sv_launcher', 'fivem').toLowerCase() === 'vmp' ? 'vmp' : 'fivem');
