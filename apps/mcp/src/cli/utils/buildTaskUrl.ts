/**
 * 拼接 teambition 任务的前台访问链接。
 *
 * 链接格式:https://www.teambition.com/project/{projectId}/sprint/section/{sprintId}/task/{taskId}
 * open api 不直接返回任务链接,按此前台 URL 规则拼接。三个 id 均可从已落盘的
 * 任务数据(workflow/<id>/task.json)取得。
 */
export const buildTaskUrl = (projectId: string, sprintId: string, taskId: string): string => {
  if (!projectId || !sprintId || !taskId) {
    throw new Error('projectId、sprintId、taskId 都不能为空')
  }
  return `https://www.teambition.com/project/${projectId}/sprint/section/${sprintId}/task/${taskId}`
}
