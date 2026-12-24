/** @easywork/gitlab — GitLab Open API 客户端(独立包)。 */
export {
  getGitLabConfig,
  getGitLabCredentials,
  resetSecretsCache,
  type GitLabConfig,
  type GitLabCredentials,
} from './config'
export { getMergeMembers } from './getMergeMembers'
export { getMergeRequest } from './getMergeRequest'
export { getMergeRequestDetail, type MergeRequestDetail } from './getMergeRequestDetail'
export { getMergeRequestCommits, type MergeRequestCommit } from './getMergeRequestCommits'
export { compareBranches, type CompareBranchesResult } from './compareBranches'
export { createMergeRequest, type CreateMergeRequestPayload } from './createMergeRequest'
export {
  updateMergeRequest,
  type UpdateMergeRequestPayload,
  type UpdateMergeRequestDeps,
  type UpdatedMergeRequest,
  type MergeRequestStateEvent,
} from './updateMergeRequest'
export type { MergeMember, MergeRequestInfo } from './types'
export { getMergeRequestDiscussions } from './getMergeRequestDiscussions'
export type { Discussion, DiscussionNote } from './discussionTypes'
export { createMergeRequestNote } from './createMergeRequestNote'
export { resolveDiscussion } from './resolveDiscussion'
export { getUser, type GitLabUser } from './getUser'
export {
  listMergeRequests,
  encodeProjectId,
  type ListMergeRequestsOptions,
  type ListMergeRequestsResult,
  type ListMergeRequestsDeps,
  type MergeRequestScope,
  type MergeRequestState,
  type MergeRequestOrderBy,
  type MergeRequestSort,
  type MergeRequestSummary,
  type MergeRequestUserSummary,
} from './listMergeRequests'
