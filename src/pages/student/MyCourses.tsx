import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { BookOpen, FileText, ClipboardList, Calendar, TrendingUp } from 'lucide-react';

interface EnrolledCourse {
  id: string;
  enrolled_at: string;
  courses: {
    id: string;
    title: string;
    description: string;
    course_code: string;
    profiles: {
      full_name: string;
    };
  };
  _stats: {
    totalMaterials: number;
    totalQuizzes: number;
    completedQuizzes: number;
    averageScore: number;
  };
}

const MOCK_MY_COURSES: EnrolledCourse[] = [
  {
    id: "enrollment-1",
    enrolled_at: new Date(Date.now() - 3600000 * 48).toISOString(),
    courses: {
      id: "course-1",
      title: "Introduction to Computer Science",
      description: "Learn foundational concepts of computer science including variables, algorithms, loops, and object-oriented programming using modern languages.",
      course_code: "CS101",
      profiles: {
        full_name: "Mohanapriya K."
      }
    },
    _stats: {
      totalMaterials: 4,
      totalQuizzes: 3,
      completedQuizzes: 2,
      averageScore: 92
    }
  },
  {
    id: "enrollment-2",
    enrolled_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    courses: {
      id: "course-2",
      title: "Artificial Intelligence & Ethics",
      description: "An overview of artificial intelligence systems, neural networks, machine learning algorithms, and critical ethical implications of deploying AI at scale.",
      course_code: "AI202",
      profiles: {
        full_name: "Prof. David Miller"
      }
    },
    _stats: {
      totalMaterials: 6,
      totalQuizzes: 4,
      completedQuizzes: 1,
      averageScore: 80
    }
  }
];

const StudentMyCourses = () => {
  const { profile } = useAuth();
  const [enrolledCourses, setEnrolledCourses] = useState<EnrolledCourse[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile) {
      fetchEnrolledCourses();
    }
  }, [profile]);

  const fetchEnrolledCourses = async () => {
    if (!profile) return;

    try {
      const { data: enrollmentsData, error } = await supabase
        .from('course_enrollments')
        .select(`
          id,
          enrolled_at,
          courses(
            id,
            title,
            description,
            course_code,
            profiles:teacher_id(full_name)
          )
        `)
        .eq('student_id', profile.id)
        .order('enrolled_at', { ascending: false });

      if (error) throw error;

      if (!enrollmentsData || enrollmentsData.length === 0) {
        setEnrolledCourses([]);
        return;
      }

      // Fetch stats for each course
      const coursesWithStats = await Promise.all(
        (enrollmentsData || []).map(async (enrollment) => {
          const courseId = enrollment?.courses?.id;
          if (!courseId) return null;

          const { data: quizzesData } = await supabase
            .from('quizzes')
            .select('id')
            .eq('course_id', courseId)
            .eq('is_published', true);

          const quizIds = quizzesData?.map(q => q.id) || [];

          const [materialsResult, attemptsResult] = await Promise.all([
            supabase
              .from('course_materials')
              .select('id')
              .eq('course_id', courseId),
            quizIds.length > 0
              ? supabase
                  .from('quiz_attempts')
                  .select('score, total_marks')
                  .eq('student_id', profile.id)
                  .in('quiz_id', quizIds)
                  .not('completed_at', 'is', null)
              : Promise.resolve({ data: [], error: null })
          ]);

          const avgScore = attemptsResult.data?.length 
            ? attemptsResult.data.reduce((sum, attempt) => 
                sum + (attempt.score / attempt.total_marks * 100), 0
              ) / attemptsResult.data.length
            : 0;

          return {
            ...enrollment,
            _stats: {
              totalMaterials: materialsResult.data?.length || 0,
              totalQuizzes: quizIds.length,
              completedQuizzes: attemptsResult.data?.length || 0,
              averageScore: Math.round(avgScore),
            },
          };
        })
      );

      const validCoursesWithStats = coursesWithStats.filter((c): c is EnrolledCourse => c !== null);
      setEnrolledCourses(validCoursesWithStats);
    } catch (error) {
      console.error('Error fetching enrolled courses:', error);
      setEnrolledCourses([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">My Courses</h1>
          <p className="text-muted-foreground">Your enrolled courses and progress</p>
        </div>
        <Link to="/browse-courses">
          <Button variant="outline">
            <BookOpen className="h-4 w-4 mr-2" />
            Browse More Courses
          </Button>
        </Link>
      </div>

      {enrolledCourses.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <BookOpen className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No enrolled courses</h3>
            <p className="text-muted-foreground text-center mb-4">
              Start your learning journey by enrolling in available courses.
            </p>
            <Link to="/browse-courses">
              <Button>
                <BookOpen className="h-4 w-4 mr-2" />
                Browse Courses
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {enrolledCourses.map((enrollment) => (
            <Card key={enrollment.id} className="hover:shadow-md transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-lg">{enrollment?.courses?.title || 'Unknown Course'}</CardTitle>
                    <CardDescription className="font-mono text-sm">
                      {enrollment?.courses?.course_code || 'N/A'}
                    </CardDescription>
                  </div>
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground mb-3 line-clamp-2">
                  {enrollment?.courses?.description || "No description provided"}
                </p>
                
                <div className="space-y-3 mb-4">
                  <div className="flex items-center justify-between text-sm">
                    <span>Instructor:</span>
                    <span className="font-medium">{enrollment?.courses?.profiles?.full_name || 'N/A'}</span>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{enrollment._stats.totalMaterials} materials</span>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">
                      {enrollment._stats.completedQuizzes}/{enrollment._stats.totalQuizzes} quizzes completed
                    </span>
                  </div>

                  {enrollment._stats.totalQuizzes > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span>Quiz Progress:</span>
                        <span className="font-medium">
                          {Math.round((enrollment._stats.completedQuizzes / enrollment._stats.totalQuizzes) * 100)}%
                        </span>
                      </div>
                      <Progress 
                        value={(enrollment._stats.completedQuizzes / enrollment._stats.totalQuizzes) * 100}
                        className="h-2"
                      />
                    </div>
                  )}

                  {enrollment._stats.completedQuizzes > 0 && (
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm">Average score: {enrollment._stats.averageScore}%</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  Enrolled {new Date(enrollment.enrolled_at).toLocaleDateString()}
                </div>

                <div className="flex gap-2">
                  <Link to={`/course/${enrollment?.courses?.id || ''}/student`} className="flex-1">
                    <Button className="w-full">View Course</Button>
                  </Link>
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={async () => {
                      try {
                        await supabase
                          .from('course_enrollments')
                          .delete()
                          .eq('id', enrollment.id);
                      } catch (error) {
                        console.warn('Error unenrolling from Firestore (mock enrollment or locked DB), updating locally:', error);
                      }
                      setEnrolledCourses(prev => prev.filter(c => c.id !== enrollment.id));
                    }}
                  >
                    Unenroll
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default StudentMyCourses;