import { BookCheck, Activity, Award, CheckCircle2, Circle, Lock } from "lucide-react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { CoursesService, ProgressService } from "../../client"

export function ProgressTab() {
  const queryClient = useQueryClient()

  // Fetch all courses from roadmap
  const { data: roadmapData, isLoading: isLoadingRoadmap } = useQuery({
    queryKey: ["roadmap"],
    queryFn: () => CoursesService.getRoadmap(),
  })

  // Fetch user progress
  const { data: progressData, isLoading: isLoadingProgress } = useQuery({
    queryKey: ["progress"],
    queryFn: () => ProgressService.readProgress({ skip: 0, limit: 1000 }),
  })

  // Mutation to update progress
  const updateProgressMutation = useMutation({
    mutationFn: (variables: { course_id: string; status: 'completed' | 'in_progress' }) => 
      ProgressService.updateProgress({ requestBody: variables }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["progress"] })
    },
  })

  // Mutation to delete progress
  const deleteProgressMutation = useMutation({
    mutationFn: (course_id: string) => ProgressService.deleteProgress({ courseId: course_id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["progress"] })
    },
  })

  if (isLoadingRoadmap || isLoadingProgress) {
    return <div className="flex-1 flex items-center justify-center">Đang tải dữ liệu...</div>
  }

  const courses = roadmapData?.nodes || []
  const progresses = progressData?.data || []
  
  // Create a map for quick lookup
  const progressMap = new Map(progresses.map(p => [p.course_id, p]))
  const completedCourseIds = new Set(
    progresses.filter(p => p.status === 'completed').map(p => p.course_id)
  )

  // Calculate stats
  const completedCourses = completedCourseIds.size
  const inProgressCourses = progresses.filter(p => p.status === 'in_progress').length
  
  const totalCredits = completedCourses * 3 // Mocked calculation

  const handleToggleCourse = (courseId: string) => {
    const existing = progressMap.get(courseId)
    if (existing?.status === 'completed') {
      deleteProgressMutation.mutate(courseId)
    } else {
      updateProgressMutation.mutate({ course_id: courseId, status: 'completed' })
    }
  }

  // Determine eligible courses
  const getStatus = (courseId: string) => {
    if (completedCourseIds.has(courseId)) return 'completed';
    
    // Find all prerequisites for this course.
    const prerequisites = (roadmapData?.edges || [])
      .filter(e => e.target === courseId && e.type === "HAS_PREREQUISITE")
      .map(e => e.source);
      
    if (prerequisites.length === 0) return 'eligible';
    
    const allPreReqsCompleted = prerequisites.every(reqId => completedCourseIds.has(reqId));
    return allPreReqsCompleted ? 'eligible' : 'locked';
  };

  return (
    <div className="flex-1 p-6 flex flex-col h-full bg-card/30 overflow-y-auto">
      <div className="mb-8">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2 mb-2">
          <Activity className="w-6 h-6 text-primary" />
          Tiến độ Học tập của tôi
        </h2>
        <p className="text-muted-foreground">Theo dõi và quản lý các môn học bạn đã hoàn thành.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 shrink-0">
        <div className="p-4 rounded-xl glass-panel flex flex-col justify-center items-center text-center gap-2 border-primary/20">
          <BookCheck className="w-8 h-8 text-green-500" />
          <h3 className="font-semibold text-lg">Đã hoàn thành</h3>
          <span className="text-3xl font-bold text-green-500">{completedCourses}</span>
          <span className="text-sm text-muted-foreground">môn học</span>
        </div>
        <div className="p-4 rounded-xl glass-panel flex flex-col justify-center items-center text-center gap-2 border-primary/20">
          <Activity className="w-8 h-8 text-yellow-500" />
          <h3 className="font-semibold text-lg">Đang học</h3>
          <span className="text-3xl font-bold text-yellow-500">{inProgressCourses}</span>
          <span className="text-sm text-muted-foreground">môn học</span>
        </div>
        <div className="p-4 rounded-xl glass-panel flex flex-col justify-center items-center text-center gap-2 border-primary/20">
          <Award className="w-8 h-8 text-blue-500" />
          <h3 className="font-semibold text-lg">Tín chỉ ước tính</h3>
          <span className="text-3xl font-bold text-blue-500">{totalCredits}</span>
          <span className="text-sm text-muted-foreground">tín chỉ (3 TC/môn)</span>
        </div>
      </div>

      <div className="flex-1 rounded-xl glass-panel p-6 flex flex-col">
        <h3 className="text-xl font-semibold mb-4">Danh sách môn học trong Chương trình đào tạo</h3>
        <div className="flex-1 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
          {courses.map(course => {
            const status = getStatus(course.id)
            const isCompleted = status === 'completed'
            const isLocked = status === 'locked'

            return (
              <div 
                key={course.id} 
                className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${isLocked ? 'opacity-60 bg-muted/20 border-transparent' : 'hover:bg-muted/50 border-transparent hover:border-border'}`}
              >
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => handleToggleCourse(course.id)}
                    disabled={isLocked}
                    className={`flex-shrink-0 transition-colors focus:outline-none ${isLocked ? 'cursor-not-allowed text-muted-foreground/50' : 'text-muted-foreground hover:text-primary'}`}
                    title={isCompleted ? "Hủy hoàn thành" : isLocked ? "Chưa đủ điều kiện (Thiếu môn tiên quyết)" : "Đánh dấu hoàn thành"}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-6 h-6 text-green-500" />
                    ) : isLocked ? (
                      <Lock className="w-6 h-6" />
                    ) : (
                      <Circle className="w-6 h-6" />
                    )}
                  </button>
                  <div>
                    <p className={`font-medium ${isCompleted ? 'text-muted-foreground line-through' : ''}`}>
                      {course.name}
                    </p>
                    <p className="text-xs text-muted-foreground font-mono">{course.id}</p>
                  </div>
                </div>
                {isCompleted && (
                  <span className="text-xs font-semibold px-2 py-1 bg-green-500/10 text-green-500 rounded-full">
                    Hoàn thành
                  </span>
                )}
                {isLocked && (
                  <span className="text-xs font-semibold px-2 py-1 bg-muted text-muted-foreground rounded-full">
                    Chưa mở khóa
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
