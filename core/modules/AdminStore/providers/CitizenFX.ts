const modulename = 'AdminStore:CfxProvider';
import crypto from 'node:crypto';
import { BaseClient, Issuer, custom } from 'openid-client';
import { URL } from 'node:url';
import consoleFactory from '@lib/console';
import { z } from 'zod';
import got from '@lib/got';
import { getLauncher, type Launcher } from '@lib/launcher';
const console = consoleFactory(modulename);

const userInfoSchema = z.object({
    name: z.string().min(1),
    profile: z.string().min(1),
    nameid: z.string().min(1),
});
export type UserInfoType = z.infer<typeof userInfoSchema> & { picture: string | undefined };

const getOauthState = (stateKern: string) => {
    const stateSeed = `tx:${getLauncher() === 'vmp' ? 'vmp' : 'cfxre'}:${stateKern}`;
    return crypto.createHash('SHA1').update(stateSeed).digest('hex');
};


export default class CfxProvider {
    private client?: BaseClient;
    private launcher?: Launcher;

    constructor() {
        this.configureClient();
    }

    private configureClient() {
        const launcher = getLauncher();
        if (this.launcher === launcher) return;
        //NOTE: using static config due to performance concerns
        // const fivemIssuer = await Issuer.discover('https://idms.fivem.net/.well-known/openid-configuration');
        const fivemIssuer = new Issuer({ 'issuer': 'https://idms.fivem.net', 'jwks_uri': 'https://idms.fivem.net/.well-known/openid-configuration/jwks', 'authorization_endpoint': 'https://idms.fivem.net/connect/authorize', 'token_endpoint': 'https://idms.fivem.net/connect/token', 'userinfo_endpoint': 'https://idms.fivem.net/connect/userinfo', 'end_session_endpoint': 'https://idms.fivem.net/connect/endsession', 'check_session_iframe': 'https://idms.fivem.net/connect/checksession', 'revocation_endpoint': 'https://idms.fivem.net/connect/revocation', 'introspection_endpoint': 'https://idms.fivem.net/connect/introspect', 'device_authorization_endpoint': 'https://idms.fivem.net/connect/deviceauthorization', 'frontchannel_logout_supported': true, 'frontchannel_logout_session_supported': true, 'backchannel_logout_supported': true, 'backchannel_logout_session_supported': true, 'scopes_supported': ['openid', 'email', 'identify', 'offline_access'], 'claims_supported': ['sub', 'email', 'email_verified', 'nameid', 'name', 'picture', 'profile'], 'grant_types_supported': ['authorization_code', 'client_credentials', 'refresh_token', 'implicit', 'urn:ietf:params:oauth:grant-type:device_code'], 'response_types_supported': ['code', 'token', 'id_token', 'id_token token', 'code id_token', 'code token', 'code id_token token'], 'response_modes_supported': ['form_post', 'query', 'fragment'], 'token_endpoint_auth_methods_supported': ['client_secret_basic', 'client_secret_post'], 'subject_types_supported': ['public'], 'id_token_signing_alg_values_supported': ['RS256'], 'code_challenge_methods_supported': ['plain', 'S256'], 'request_parameter_supported': true });

        if (launcher === 'vmp') {
            fivemIssuer.metadata.authorization_endpoint = 'https://sso.vmp.ir/index.php?work=url';
        }
        this.client = new fivemIssuer.Client({
            client_id: launcher === 'vmp' ? 'txAdmin' : 'txadmin_test',
            client_secret: launcher === 'vmp' ? undefined : 'txadmin_test',
            response_types: ['openid'],
        });
        this.launcher = launcher;
        this.client[custom.clock_tolerance] = 2 * 60 * 60; //Two hours due to the DST change.
        custom.setHttpOptionsDefaults({
            timeout: 10000,
        });
    }


    /**
     * Returns the Provider Auth URL
     */
    getAuthURL(redirectUri: string, stateKern: string) {
        this.configureClient();
        if (!this.client) throw new Error(`${modulename} is not ready`);

        const url = this.client.authorizationUrl({
            redirect_uri: redirectUri,
            state: getOauthState(stateKern),
            response_type: 'code',
            scope: 'openid identify',
        });
        if (typeof url !== 'string') throw new Error('url is not string');
        return url;
    }


    /**
     * Processes the callback and returns the tokenSet
     */
    async processCallback(sessionCallbackUri: string, sessionStateKern: string, callbackUri: string) {
        this.configureClient();
        if (!this.client) throw new Error(`${modulename} is not ready`);

        //Process the request
        const parsedUri = new URL(callbackUri);
        const callback = parsedUri.searchParams;
        const callbackCode = callback.get('code');
        const callbackState = callback.get('state');
        if (typeof callbackCode !== 'string') throw new Error('code not present');
        if (typeof callbackState !== 'string') throw new Error('state not present');

        //Exchange code for token
        if (getLauncher() === 'vmp') {
            if (callbackState !== getOauthState(sessionStateKern)) throw new Error('Invalid callback state');
            return { access_token: callbackCode };
        }
        const tokenSet = await this.client.callback(
            sessionCallbackUri,
            {
                code: callbackCode,
                state: callbackState,
            },
            {
                state: getOauthState(sessionStateKern)
            }
        );
        if (typeof tokenSet !== 'object') throw new Error('tokenSet is not an object');
        if (typeof tokenSet.access_token == 'undefined') throw new Error('access_token not present');
        if (typeof tokenSet.expires_at == 'undefined') throw new Error('expires_at not present');
        return tokenSet;
    }


    /**
     * Gets user info via access token
     */
    async getUserInfo(accessToken: string): Promise<UserInfoType> {
        this.configureClient();
        if (!this.client) throw new Error(`${modulename} is not ready`);

        //Perform introspection
        const userInfo = getLauncher() === 'vmp'
            ? await got('https://sso.vmp.ir/index.php?work=getData', {
                searchParams: { code: accessToken },
                followRedirect: false,
                retry: { limit: 0 },
            }).json<unknown>()
            : await this.client.userinfo(accessToken);
        const parsed = userInfoSchema.parse(userInfo);
        let picture: string | undefined;
        const rawPicture = (userInfo as Record<string, unknown>).picture;
        if (typeof rawPicture === 'string' && rawPicture.startsWith('https://')) {
            picture = rawPicture;
        }

        return { ...parsed, picture };
    }
};
