import { useState, type DragEvent } from "react"
import { Link } from "react-router-dom"
import { FolderInput, GripVertical, Pencil, Trash2 } from "lucide-react"

import type { Student } from "../types/student"
import { formatStudentClassroom } from "../classroom-options"
import type { StudentFolderView } from "../folders/types"
import { STUDENT_DRAG_TYPE } from "../folders/move-student"

type Props = {
  student: Student
  canManage?: boolean
  isMoving?: boolean
  moveTargets?: StudentFolderView[]
  onEdit?: (student: Student) => void
  onDelete?: (student: Student) => void
  onMove?: (student: Student, folder: StudentFolderView) => void
  onDragStateChange?: (student: Student | null) => void
}

export function StudentCard({
  student,
  canManage,
  isMoving,
  moveTargets = [],
  onEdit,
  onDelete,
  onMove,
  onDragStateChange,
}: Props) {
  const [isDragging, setIsDragging] = useState(false)
  const canMove = Boolean(canManage && onMove && moveTargets.length)

  function handleDragStart(event: DragEvent<HTMLElement>) {
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData(STUDENT_DRAG_TYPE, String(student.id))
    event.dataTransfer.setData("text/plain", student.name)
    setIsDragging(true)
    onDragStateChange?.(student)
  }

  function handleDragEnd() {
    setIsDragging(false)
    onDragStateChange?.(null)
  }

  return (
    <article
      draggable={canMove}
      onDragStart={canMove ? handleDragStart : undefined}
      onDragEnd={canMove ? handleDragEnd : undefined}
      aria-busy={isMoving || undefined}
      className={[
        "interactive-card relative rounded-2xl border border-blue-100 bg-white p-5 shadow-sm hover:border-blue-300 hover:shadow-md",
        canMove ? "cursor-grab active:cursor-grabbing" : "",
        isDragging ? "is-dragging" : "",
        isMoving ? "is-moving" : "",
      ].join(" ")}
    >
      {canMove ? (
        <span
          aria-hidden="true"
          title="Arraste para outra turma ou pasta"
          className="absolute right-2 top-2 rounded-md p-1 text-blue-300 transition-colors group-hover:text-blue-500"
        >
          <GripVertical size={16} />
        </span>
      ) : null}

      <Link to={`/students/${student.id}`} draggable={false} className="block">
        <div className="mb-4 flex items-start justify-between gap-3 pr-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-blue-950">
              {student.name}
            </h2>

            <p className="text-sm text-blue-600">
              {student.diagnosis || "Sem diagnóstico"}
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
            {student.age !== null ? `${student.age} anos` : "Idade não informada"}
          </span>
        </div>

        <div className="space-y-1 text-sm text-zinc-600">
          <p>
            Escola:{" "}
            <span className="font-medium">
              {student.school_name || "-"}
            </span>
          </p>

          <p>
            Turma:{" "}
            <span className="font-medium">
              {formatStudentClassroom(student.school_grade, student.class_group)}
            </span>
          </p>

          <p>
            Responsável:{" "}
            <span className="font-medium">
              {student.guardian_name || "-"}
            </span>
          </p>
        </div>
      </Link>

      {canManage && (
        <div className="mt-4 space-y-2 border-t border-blue-50 pt-4">
          {canMove ? (
            <label className="flex items-center gap-2 rounded-xl border border-blue-100 px-3 py-2 text-sm text-blue-700 transition-colors focus-within:border-blue-400 hover:bg-blue-50">
              <FolderInput size={16} className="shrink-0" />
              <span className="sr-only">Mover {student.name} para</span>
              <select
                value=""
                disabled={isMoving}
                onChange={(event) => {
                  const target = moveTargets.find((folder) => folder.key === event.target.value)
                  if (target) onMove?.(student, target)
                }}
                className="w-full cursor-pointer bg-transparent font-medium outline-none disabled:cursor-wait"
              >
                <option value="">{isMoving ? "Movendo..." : "Mover para…"}</option>
                {moveTargets.map((folder) => (
                  <option key={folder.key} value={folder.key}>
                    {folder.label}
                    {folder.isCustom ? " (pasta)" : ` — ${folder.description}`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="flex gap-2">
            <button type="button" onClick={() => onEdit?.(student)} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-blue-100 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50">
              <Pencil size={16} />
              Editar
            </button>
            <button type="button" onClick={() => onDelete?.(student)} className="flex items-center justify-center gap-2 rounded-xl border border-red-100 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50" aria-label={`Remover ${student.name}`}>
              <Trash2 size={16} />
              Remover
            </button>
          </div>
        </div>
      )}
    </article>
  )
}
