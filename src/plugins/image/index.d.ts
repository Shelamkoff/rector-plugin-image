import type {} from './locale/keys.js'
/**
 * Create an immutable Image block definition with optional upload/source actions and stylesheet configuration.
 * @param {{uploadFile?:ImageUpload,actions?:Array<{icon?:string,label:string,handler:ImageSourceHandler}>,injectStyles?:boolean,css?:string}} [config]
 * @returns {import('@shelamkoff/rector-model/plugin-kit/types').BlockPluginDefinition<any>}
 */
export function createImagePlugin(config?: {
    uploadFile?: ImageUpload;
    actions?: Array<{
        icon?: string;
        label: string;
        handler: ImageSourceHandler;
    }>;
    injectStyles?: boolean;
    css?: string;
}): import("@shelamkoff/rector-model/plugin-kit/types.js").BlockPluginDefinition<any>;
export type ImageSourceResult = {
    url: string;
    alt?: string;
};
export type ImageUpload = (file: File, context: {
    signal: AbortSignal;
}) => Promise<ImageSourceResult>;
export type ImageSourceHandler = (context: {
    signal: AbortSignal;
}) => Promise<ImageSourceResult | null>;
