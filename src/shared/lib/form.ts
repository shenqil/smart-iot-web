import type { FormInstance } from 'antd'
import { type ApiError, toFormErrors } from '@/api/errors'

/**
 * 422 字段错误回填到表单；返回无法对应字段的错误文案。
 * fieldMap 将后端顶层字段名（含数组下标，如 siteIds[0]）映射并折叠为单个标量表单字段名（如 siteId）
 */
export function applyFormErrors(
  // biome-ignore lint/suspicious/noExplicitAny: 适用于任意表单
  form: FormInstance<any>,
  err: ApiError,
  fieldMap?: Record<string, string>,
): string[] {
  const { fields, rest } = toFormErrors(err)
  const mapped = fieldMap
    ? fields.map((f) => {
        const first = f.name[0]
        if (typeof first === 'string' && Object.hasOwn(fieldMap, first)) {
          return { ...f, name: [fieldMap[first]] }
        }
        return f
      })
    : fields
  form.setFields(mapped)
  return rest
}

export const isValidationError = (e: ApiError) => e.status === 422 && e.details.length > 0
