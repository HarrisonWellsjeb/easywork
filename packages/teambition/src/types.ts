/** 任务工作流节点(taskflowstatus 原始返回项)。 */
export interface TeambitionTaskTfsNode {
  id: string
  name: string
  kind: string
  pos: number
  isDeleted?: boolean
}

/** 任务可用流程节点(listTaskTfs 过滤+排序后的精简项)。 */
export interface TeambitionTaskTfsListItem {
  id: string
  name: string
  kind: string
  pos: number
}

/** 富文本字段渲染结果(rtf/render 返回的单条 result)。 */
export interface TeambitionRtfRenderEntry {
  taskId: string
  rtfField: string
  html: string
  rtfValueToken: string
}
