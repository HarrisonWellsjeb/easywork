/**
 * 从 @figma/rest-api-spec re-export 常用类型，调用方只依赖 @easywork/figma 即可。
 * 冷门类型可由调用方直接 `import { type X } from '@figma/rest-api-spec'`。
 */
export type {
  GetFileResponse,
  GetFileNodesResponse,
  GetImagesResponse,
  GetImageFillsResponse,
  GetCommentsResponse,
  PostCommentRequestBody,
  PostCommentResponse,
  DeleteCommentResponse,
  GetMeResponse,
  GetLocalVariablesResponse,
  GetPublishedVariablesResponse,
  PostVariablesRequestBody,
} from '@figma/rest-api-spec'
