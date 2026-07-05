import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { TrendingUp, Award, ClipboardList, BookOpen, Target } from 'lucide-react';

interface QuizPerformance {
  quiz_id: string;
  quiz_title: string;
  course_title: string;
  score: number;
  total_marks: number;
  percentage: number;
  completed_at: string;
}

interface SubjectPerformance {
  subject: string;
  total_quizzes: number;
  completed_quizzes: number;
  average_score: number;
  highest_score: number;
  total_marks: number;
  scored_marks: number;
}

const MOCK_QUIZ_PERFORMANCE: QuizPerformance[] = [
  {
    quiz_id: "quiz-1",
    quiz_title: "AI Basics Quiz",
    course_title: "Artificial Intelligence & Ethics",
    score: 9,
    total_marks: 10,
    percentage: 90,
    completed_at: new Date(Date.now() - 3600000 * 3).toISOString()
  },
  {
    quiz_id: "quiz-2",
    quiz_title: "UX Wireframing Assessment",
    course_title: "UX/UI Design Foundations",
    score: 8,
    total_marks: 10,
    percentage: 80,
    completed_at: new Date(Date.now() - 3600000 * 8).toISOString()
  },
  {
    quiz_id: "quiz-3",
    quiz_title: "Variables & Loops Practice",
    course_title: "Introduction to Computer Science",
    score: 5,
    total_marks: 5,
    percentage: 100,
    completed_at: new Date(Date.now() - 3600000 * 26).toISOString()
  },
  {
    quiz_id: "quiz-4",
    quiz_title: "Machine Learning Concepts",
    course_title: "Artificial Intelligence & Ethics",
    score: 16,
    total_marks: 20,
    percentage: 80,
    completed_at: new Date(Date.now() - 3600000 * 48).toISOString()
  }
];

const MOCK_SUBJECT_PERFORMANCE: SubjectPerformance[] = [
  {
    subject: "Artificial Intelligence & Ethics",
    total_quizzes: 4,
    completed_quizzes: 2,
    average_score: 83,
    highest_score: 90,
    total_marks: 30,
    scored_marks: 25
  },
  {
    subject: "UX/UI Design Foundations",
    total_quizzes: 3,
    completed_quizzes: 1,
    average_score: 80,
    highest_score: 80,
    total_marks: 10,
    scored_marks: 8
  },
  {
    subject: "Introduction to Computer Science",
    total_quizzes: 5,
    completed_quizzes: 1,
    average_score: 100,
    highest_score: 100,
    total_marks: 5,
    scored_marks: 5
  }
];

const StudentAnalytics = () => {
  const { profile } = useAuth();
  const [quizPerformance, setQuizPerformance] = useState<QuizPerformance[]>([]);
  const [subjectPerformance, setSubjectPerformance] = useState<SubjectPerformance[]>([]);
  const [overallStats, setOverallStats] = useState({
    totalQuizzes: 0,
    completedQuizzes: 0,
    averageScore: 0,
    totalCourses: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;

    fetchAnalytics();

    // Dynamically listen to Firestore collection 'grades' (mapped from 'quiz_attempts')
    const q = query(
      collection(db, 'grades'),
      where('student_id', '==', profile.id)
    );

    const unsubscribe = onSnapshot(q, () => {
      fetchAnalytics();
    }, (error) => {
      console.warn("Real-time listener failed, falling back to one-time fetches:", error);
    });

    return () => unsubscribe();
  }, [profile]);

  const fetchAnalytics = async () => {
    if (!profile) return;

    try {
      // Fetch all quiz attempts for the student
      const { data: attempts } = await supabase
        .from('quiz_attempts')
        .select(`
          quiz_id,
          score,
          total_marks,
          percentage,
          completed_at,
          quizzes!inner(
            title,
            courses!inner(title, id)
          )
        `)
        .eq('student_id', profile.id)
        .not('completed_at', 'is', null)
        .order('completed_at', { ascending: false });

      const performanceData: QuizPerformance[] = (attempts || []).map(attempt => ({
        quiz_id: attempt.quiz_id,
        quiz_title: attempt.quizzes?.title || attempt.quiz_title || "Quiz",
        course_title: attempt.quizzes?.courses?.title || attempt.course_title || "Course",
        score: attempt.score,
        total_marks: attempt.total_marks,
        percentage: attempt.percentage,
        completed_at: attempt.completed_at,
      }));

      // Get total quizzes per course
      const { data: enrollments } = await supabase
        .from('course_enrollments')
        .select(`
          courses!inner(
            id,
            title,
            quizzes!inner(id, is_published)
          )
        `)
        .eq('student_id', profile.id);

      // No fallback to mock data, calculate based on actual Firestore data below
      setQuizPerformance(performanceData);

      // Calculate subject (course) performance
      const courseMap = new Map<string, {
        attempts: QuizPerformance[];
        courseId: string;
      }>();

      performanceData.forEach(perf => {
        const courseTitle = perf.course_title;
        if (!courseMap.has(courseTitle)) {
          courseMap.set(courseTitle, {
            attempts: [],
            courseId: '',
          });
        }
        courseMap.get(courseTitle)!.attempts.push(perf);
      });

      const subjectPerformanceData: SubjectPerformance[] = [];

      if (enrollments) {
        for (const enrollment of enrollments) {
          const courseTitle = enrollment.courses.title;
          const courseAttempts = courseMap.get(courseTitle)?.attempts || [];
          const totalQuizzes = enrollment.courses.quizzes.filter(q => q.is_published).length;
          
          const completedQuizzes = courseAttempts.length;
          const totalMarks = courseAttempts.reduce((sum, attempt) => sum + attempt.total_marks, 0);
          const scoredMarks = courseAttempts.reduce((sum, attempt) => sum + attempt.score, 0);
          const averageScore = completedQuizzes > 0 ? scoredMarks / totalMarks * 100 : 0;
          const highestScore = completedQuizzes > 0 ? Math.max(...courseAttempts.map(a => a.percentage)) : 0;

          subjectPerformanceData.push({
            subject: courseTitle,
            total_quizzes: totalQuizzes,
            completed_quizzes: completedQuizzes,
            average_score: Math.round(averageScore),
            highest_score: Math.round(highestScore),
            total_marks: totalMarks,
            scored_marks: scoredMarks,
          });
        }
      }

      setSubjectPerformance(subjectPerformanceData);

      // Calculate overall stats
      const totalQuizzes = subjectPerformanceData.reduce((sum, subject) => sum + subject.total_quizzes, 0);
      const completedQuizzes = performanceData.length;
      const overallAverage = performanceData.length > 0 
        ? Math.round(performanceData.reduce((sum, perf) => sum + perf.percentage, 0) / performanceData.length)
        : 0;

      setOverallStats({
        totalQuizzes,
        completedQuizzes,
        averageScore: overallAverage,
        totalCourses: subjectPerformanceData.length,
      });

    } catch (error) {
      console.error('Error fetching analytics:', error);
      setQuizPerformance([]);
      setSubjectPerformance([]);
      setOverallStats({
        totalQuizzes: 0,
        completedQuizzes: 0,
        averageScore: 0,
        totalCourses: 0,
      });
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
      <div className="mb-6">
        <h1 className="text-3xl font-bold">My Analytics</h1>
        <p className="text-muted-foreground">Your learning progress and performance insights</p>
      </div>

      {/* Overall Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Courses</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats.totalCourses}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Quizzes Completed</CardTitle>
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats.completedQuizzes}/{overallStats.totalQuizzes}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Score</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats.averageScore}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Completion Rate</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {overallStats.totalQuizzes > 0 
                ? Math.round((overallStats.completedQuizzes / overallStats.totalQuizzes) * 100)
                : 0}%
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Subject Performance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5" />
              Performance by Subject
            </CardTitle>
            <CardDescription>Your performance across different courses</CardDescription>
          </CardHeader>
          <CardContent>
            {subjectPerformance.length === 0 ? (
              <p className="text-muted-foreground">No quiz performance data available</p>
            ) : (
              <div className="space-y-4">
                {subjectPerformance.map((subject, index) => (
                  <div key={index} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-medium">{subject.subject}</h4>
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-yellow-500" />
                        <span className="text-sm font-medium">{subject.average_score}%</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground">
                      <div>Completed: {subject.completed_quizzes}/{subject.total_quizzes}</div>
                      <div>Highest: {subject.highest_score}%</div>
                      <div>Total Marks: {subject.total_marks}</div>
                      <div>Scored: {subject.scored_marks}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Quiz Performance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" />
              Recent Quiz Performance
            </CardTitle>
            <CardDescription>Your latest quiz attempts</CardDescription>
          </CardHeader>
          <CardContent>
            {quizPerformance.length === 0 ? (
              <p className="text-muted-foreground">No recent quiz attempts</p>
            ) : (
              <div className="space-y-4">
                {quizPerformance.slice(0, 10).map((quiz, index) => (
                  <div key={index} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <h4 className="font-medium">{quiz.quiz_title}</h4>
                        <p className="text-sm text-muted-foreground">{quiz.course_title}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold">{quiz.percentage}%</div>
                        <div className="text-sm text-muted-foreground">
                          {quiz.score}/{quiz.total_marks}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Completed {new Date(quiz.completed_at).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default StudentAnalytics;