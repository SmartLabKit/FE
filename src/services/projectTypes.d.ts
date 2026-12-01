export interface BorrowDeadlineResponse {
  dueDate: string
  borrowCloseDate: string
  semesterCode: string
  daysLeft: number
  daysLeftToBorrow: number
  cutoffDaysBeforeDue: number
  canBorrow: boolean
  supplementaryOpenDate: string | null
  supplementaryUsedCount: number
  supplementaryMaxTimes: number
  supplementaryRemainingCount: number
  canSupplementaryBorrow: boolean
}
