/** MR discussion 中的单条 note（评论）。 */
export interface DiscussionNote {
  id: number
  type: string | null
  body: string
  attachment: string | null
  author: {
    id: number
    name: string
    username: string
    state: string
    avatar_url: string | null
    web_url: string
  }
  created_at: string
  updated_at: string
  system: boolean
  noteable_id: number
  noteable_type: string
  project_id: number | null
  resolvable: boolean
  resolved: boolean
  resolved_by: {
    id: number
    name: string
    username: string
    state: string
    avatar_url: string | null
    web_url: string
  } | null
  noteable_iid: number
  position: {
    base_sha: string
    start_sha: string
    head_sha: string
    old_path: string | null
    new_path: string | null
    position_type: string
    old_line: number | null
    new_line: number | null
  } | null
}

/** MR discussion thread（包含一组 notes）。 */
export interface Discussion {
  id: string
  individual_note: boolean
  notes: DiscussionNote[]
}
