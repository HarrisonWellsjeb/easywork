#!/usr/bin/env node
/**
 * 按姓名关键字搜索企业成员（CLI 调试入口 + 核心函数）。
 * 用法: node searchOrgMember.js --query <姓名关键字> [--page-size <n>]
 */
import { searchOrgMembers } from '@easywork/teambition'

/** searchOrgMember 工具 options。 */
export interface SearchOrgMemberOptions {
  /** 必填。成员姓名关键字（如「江杰」） */
  query: string
  /** 可选。每页数量 */
  pageSize?: number
}

/**
 * 搜索企业成员核心函数：按姓名关键字查询，返回 userId/name 等精简字段。
 * 原子工具：查询后直接返回数据，不落盘。
 * @param options.query 必填，姓名关键字
 * @param options.pageSize 可选，每页数量
 * @returns 成员列表（[{ userId, name, title, email, isDisabled }]）
 */
export async function searchOrgMemberTool(options: SearchOrgMemberOptions): Promise<unknown> {
  const { query, pageSize } = options
  if (!query || !String(query).trim()) {
    throw new Error('缺少必填参数：--query（姓名关键字）')
  }
  console.error(`searchOrgMember query : ${String(query).trim()}`)
  return searchOrgMembers(String(query).trim(), { pageSize })
}
