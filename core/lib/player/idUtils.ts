import type { PlayerIdsObjectType } from "@shared/otherTypes";
import consts from "@shared/consts";
import { shortenId } from "@shared/utils";
import { getLauncher } from '@lib/launcher';


/**
 * Validates a single identifier and return its parts lowercased
 */
export const parsePlayerId = (idString: string) => {
    if (typeof idString !== 'string') {
        return { isIdValid: false, idType: null, idValue: null, idlowerCased: null };
    }

    const idlowerCased = idString.toLocaleLowerCase();
    const [idType, idValue] = idlowerCased.split(':', 2);
    const validator = consts.validIdentifiers[idType as keyof typeof consts.validIdentifiers];
    const launcher = getLauncher();
    const validLauncherId = (idType !== 'fivem' || launcher === 'fivem')
        && (idType !== 'vmp' || launcher === 'vmp');
    const validLicenseLength = !['license', 'license2'].includes(idType)
        || idValue.length === (launcher === 'vmp' ? 18 : 40);
    if (validator && validLauncherId && validLicenseLength && validator.test(idlowerCased)) {
        return { isIdValid: true, idType, idValue, idlowerCased };
    } else {
        return { isIdValid: false, idType, idValue, idlowerCased };
    }
}


/**
 * Get valid, invalid and license identifier from array of ids
 */
export const parsePlayerIds = (ids: string[]) => {
    let invalidIdsArray: string[] = [];
    let validIdsArray: string[] = [];
    const validIdsObject: PlayerIdsObjectType = {
        discord: null,
        fivem: null,
        vmp: null,
        license: null,
        license2: null,
        live: null,
        steam: null,
        xbl: null,
    }

    for (const idString of ids) {
        if (typeof idString !== 'string') continue;
        const { isIdValid, idType, idValue } = parsePlayerId(idString);
        if (isIdValid) {
            validIdsArray.push(idString);
            validIdsObject[idType as keyof PlayerIdsObjectType] = idValue;
        } else {
            invalidIdsArray.push(idString);
        }
    }

    return { invalidIdsArray, validIdsArray, validIdsObject };
}


/**
 * Get valid and invalid player HWIDs
 */
export const filterPlayerHwids = (hwids: string[]) => {
    let invalidHwidsArray: string[] = [];
    let validHwidsArray: string[] = [];

    for (const hwidString of hwids) {
        if (typeof hwidString !== 'string') continue;
        const validForLauncher = getLauncher() === 'vmp'
            ? /^.{32,40}$/.test(hwidString)
            : /^[0-9A-Fa-f]{1,2}:[0-9A-Fa-f]{64}$/.test(hwidString);
        if (validForLauncher) {
            validHwidsArray.push(hwidString);
        } else {
            invalidHwidsArray.push(hwidString);
        }
    }

    return { invalidHwidsArray, validHwidsArray };
}

export const isTokenOnlyJoinEligible = (
    whitelistMode: string,
    validIds: string[],
    validHwids: string[],
) => getLauncher() === 'vmp'
    && whitelistMode === 'disabled'
    && validIds.length === 0
    && new Set(validHwids).size >= 2;


/**
 * Attempts to parse a user-provided string into an array of valid identifiers.
 * This function is lenient and will attempt to parse any string into an array of valid identifiers.
 * For non-prefixed ids, it will attempt to parse it as discord, fivem, steam, or license.
 * Returns an array of valid ids/hwids, and array of invalid identifiers.
 * 
 * Stricter version of this function is parsePlayerIds
 */
export const parseLaxIdsArrayInput = (fullInput: string) => {
    const validIds: string[] = [];
    const validHwids: string[] = [];
    const invalids: string[] = [];

    if (typeof fullInput !== 'string') {
        return { validIds, validHwids, invalids };
    }
    const inputs = fullInput.toLowerCase().split(/[,;\s]+/g).filter(Boolean);

    for (const input of inputs) {
        if (input.includes(':')) {
            if (filterPlayerHwids([input]).validHwidsArray.length) {
                validHwids.push(input);
            } else if (parsePlayerId(input).isIdValid) {
                validIds.push(input);
            } else {
                invalids.push(input);
            }
        } else if (getLauncher() === 'vmp' && filterPlayerHwids([input]).validHwidsArray.length) {
            validHwids.push(input);
        } else if (consts.validIdentifierParts.discord.test(input)) {
            validIds.push(`discord:${input}`);
        } else if (consts.validIdentifierParts.fivem.test(input)) {
            validIds.push(`${getLauncher()}:${input}`);
        } else if (consts.validIdentifierParts.license.test(input) && input.length === (getLauncher() === 'vmp' ? 18 : 40)) {
            validIds.push(`license:${input}`);
        } else if (consts.validIdentifierParts.steam.test(input)) {
            validIds.push(`steam:${input}`);
        } else {
            invalids.push(input);
        }
    }

    return { validIds, validHwids, invalids };
}


/**
 * Extracts the fivem:xxxxxx identifier from the nameid field from the userInfo oauth response.
 * Example: https://forum.cfx.re/internal/user/271816 -> fivem:271816
 */
export const getIdFromOauthNameid = (nameid: string) => {
    try {
        if (getLauncher() === 'vmp') {
            return /^\d{1,8}$/.test(nameid) ? `vmp:${nameid}` : false;
        }
        const res = /\/user\/(\d{1,8})/.exec(nameid);
        //@ts-expect-error
        return `${getLauncher()}:${res[1]}`;
    } catch (error) {
        return false;
    }
}


/**
 * Returns a string of shortened IDs/HWIDs
 */
export const summarizeIdsArray = (ids: string[]) => {
    if (!Array.isArray(ids)) return '<invalid list>';
    if (ids.length === 0) return '<empty list>';
    const shortList = ids.map(id => shortenId(id)).join(', ');
    return `[${shortList}]`;
}
