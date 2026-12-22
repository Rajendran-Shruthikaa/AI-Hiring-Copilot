// SHARED: data types used by several screens.

// A stage of a position
export interface PositionStage {
  key: string
  label: string
  progress: number
  detail: string
}

// A position in a list
export interface PositionSummary {
  id: string
  title: string
  reference: string | null
  department: string | null
  location: string | null
  status: string
  requirements_version: number | null
  draft_version: number | null
  closed_at: string | null
  created_at: string
  cv_count: number
  stage: PositionStage
  hiring_manager: { id: string; name: string } | null
  is_owner: boolean
}
