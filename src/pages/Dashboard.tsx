import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BookOpen, Users, ClipboardList, Trophy, TrendingUp, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

interface Stats {
  totalCourses: number;
  totalStudents?: number;
  totalQuizzes?: number;
  averageScore?: number;
  enrolledCourses?: number;
  completedQuizzes?: number;
}

const Dashboard = () => {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats>({
    totalCourses: 0,
    totalStudents: 0,
    totalQuizzes: 0,
    averageScore: 0,
    enrolledCourses: 0,
    completedQuizzes: 0,
  });
  const [loading, setLoading] = useState(true);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);

  useEffect(() => {
    if (profile) {
      fetchDashboardData();
    }
  }, [profile]);

  const fetchDashboardData = async () => {
    if (!profile) return;

    try {
      if (profile.role === 'teacher') {
        // Teacher stats
        const [coursesResult, studentsResult, quizzesResult] = await Promise.all([
          supabase.from('courses').select('id').eq('teacher_id', profile.id),
          supabase.from('course_enrollments')
            .select('id, courses!inner(teacher_id)')
            .eq('courses.teacher_id', profile.id),
          supabase.from('quizzes')
            .select('id, courses!inner(teacher_id)')
            .eq('courses.teacher_id', profile.id),
        ]);

        // Recent course enrollments
        const { data: recentEnrollments } = await supabase
          .from('course_enrollments')
          .select(`
            id,
            enrolled_at,
            profiles!course_enrollments_student_id_fkey(full_name),
            courses!inner(title, teacher_id)
          `)
          .eq('courses.teacher_id', profile.id)
          .order('enrolled_at', { ascending: false })
          .limit(5);

        const gotCourses = coursesResult.data || [];
        const gotStudents = studentsResult.data || [];
        const gotQuizzes = quizzesResult.data || [];
        const gotActivity = recentEnrollments || [];

        setStats({
          totalCourses: gotCourses.length,
          totalStudents: gotStudents.length,
          totalQuizzes: gotQuizzes.length,
        });
        setRecentActivity(gotActivity);
      } else {
        // Student stats
        const [enrollmentsResult, attemptsResult] = await Promise.all([
          supabase.from('course_enrollments').select('id').eq('student_id', profile.id),
          supabase.from('quiz_attempts').select('score, total_marks').eq('student_id', profile.id),
        ]);

        const avgScore = attemptsResult.data?.length 
          ? attemptsResult.data.reduce((sum, attempt) => sum + (attempt.score / attempt.total_marks * 100), 0) / attemptsResult.data.length
          : 0;

        // Recent quiz attempts
        const { data: recentAttempts } = await supabase
          .from('quiz_attempts')
          .select(`
            id,
            score,
            total_marks,
            completed_at,
            quizzes(title, courses(title))
          `)
          .eq('student_id', profile.id)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false })
          .limit(5);

        const gotEnrollments = enrollmentsResult.data || [];
        const gotAttempts = attemptsResult.data || [];
        const gotActivity = recentAttempts || [];

        setStats({
          totalCourses: 0,
          enrolledCourses: gotEnrollments.length,
          completedQuizzes: gotAttempts.length,
          averageScore: Math.round(avgScore),
        });
        setRecentActivity(gotActivity);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setStats({
        totalCourses: 0,
        totalStudents: 0,
        totalQuizzes: 0,
        averageScore: 0,
        enrolledCourses: 0,
        completedQuizzes: 0,
      });
      setRecentActivity([]);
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
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Welcome back, {profile?.full_name}!</h1>
        <p className="text-muted-foreground">
          {profile?.role === 'teacher' 
            ? "Here's an overview of your teaching dashboard" 
            : "Continue your learning journey"}
        </p>
      </div>

      {/* Empty State Banner */}
      {((profile?.role === 'teacher' && stats.totalCourses === 0) || (profile?.role === 'student' && stats.enrolledCourses === 0)) && (
        <Card className="border-dashed border-2 border-primary/20 bg-primary/5">
          <CardContent className="flex flex-col items-center justify-center p-8 text-center">
            <BookOpen className="h-12 w-12 text-primary mb-4 animate-pulse" />
            <h3 className="text-xl font-bold mb-2">Welcome to NexStep!</h3>
            <p className="text-muted-foreground max-w-md">
              No active courses found. Get started by creating or enrolling in a course.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {profile?.role === 'teacher' ? (
          <>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Courses</CardTitle>
                <BookOpen className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalCourses}</div>
                <p className="text-xs text-muted-foreground">Active courses</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Students</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalStudents}</div>
                <p className="text-xs text-muted-foreground">Enrolled students</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Quizzes</CardTitle>
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalQuizzes}</div>
                <p className="text-xs text-muted-foreground">Created quizzes</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Quick Actions</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <Link to="/create-course">
                  <Button size="sm" className="w-full">Create Course</Button>
                </Link>
              </CardContent>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Enrolled Courses</CardTitle>
                <BookOpen className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.enrolledCourses}</div>
                <p className="text-xs text-muted-foreground">Active enrollments</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Completed Quizzes</CardTitle>
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.completedQuizzes}</div>
                <p className="text-xs text-muted-foreground">Quiz attempts</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Average Score</CardTitle>
                <Trophy className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.averageScore}%</div>
                <p className="text-xs text-muted-foreground">Quiz performance</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Explore</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <Link to="/browse-courses">
                  <Button size="sm" className="w-full">Browse Courses</Button>
                </Link>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>
            {profile?.role === 'teacher' 
              ? "Latest student enrollments in your courses"
              : "Your recent quiz completions"
            }
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentActivity.length > 0 ? (
            <div className="space-y-4">
              {recentActivity.map((activity, index) => (
                <div key={index} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    {profile?.role === 'teacher' ? (
                      <p className="font-medium">{activity.profiles?.full_name} enrolled in {activity.courses?.title}</p>
                    ) : (
                      <p className="font-medium">
                        Completed {activity.quizzes?.title} - Score: {activity.score}/{activity.total_marks}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {new Date(activity.enrolled_at || activity.completed_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground">No recent activity</p>
          )}
        </CardContent>
      </Card>

    </div>
  );
};

export default Dashboard;