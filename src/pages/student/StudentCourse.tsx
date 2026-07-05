import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, FileText, ClipboardList, Download, LogOut, PlayCircle } from 'lucide-react';

interface Course {
  id: string;
  title: string;
  description: string;
  course_code: string;
  pdf_link?: string;
  profiles: {
    full_name: string;
  };
}

interface CourseMaterial {
  id: string;
  title: string;
  description: string;
  file_url: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

interface Quiz {
  id: string;
  title: string;
  description: string;
  total_marks: number;
  time_limit: number;
  is_published: boolean;
  _userProgress?: {
    completed: boolean;
    score: number;
    percentage: number;
  };
}

const StudentCourse = () => {
  const { courseId } = useParams();
  const { profile } = useAuth();
  const { toast } = useToast();

  const [course, setCourse] = useState<Course | null>(null);
  const [materials, setMaterials] = useState<CourseMaterial[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollmentId, setEnrollmentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewingMaterialId, setViewingMaterialId] = useState<string | null>(null);

  useEffect(() => {
    if (profile && courseId) {
      fetchCourseDetails();
    }
  }, [profile, courseId]);

  const fetchCourseDetails = async () => {
    if (!profile || !courseId) return;

    try {
      // 1️⃣ Check enrollment
      const { data: enrollment, error: enrollmentError } = await supabase
        .from('course_enrollments')
        .select('id')
        .eq('course_id', courseId)
        .eq('student_id', profile.id)
        .single();

      if (enrollmentError || !enrollment) {
        toast({
          title: 'Error',
          description: 'You are not enrolled in this course',
          variant: 'destructive',
        });
        return;
      }

      setEnrollmentId(enrollment.id);

      // 2️⃣ Fetch course details
      const { data: courseData, error: courseError } = await supabase
        .from('courses')
        .select(`*, profiles:teacher_id(full_name)`)
        .eq('id', courseId)
        .single();

      if (courseError) throw courseError;
      setCourse(courseData);

      // 3️⃣ Fetch course materials
      const { data: materialsData, error: materialsError } = await supabase
        .from('course_materials')
        .select('*')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false });

      if (materialsError) throw materialsError;
      setMaterials(materialsData || []);

      // 4️⃣ Fetch published quizzes
      const { data: quizzesData, error: quizzesError } = await supabase
        .from('quizzes')
        .select('*')
        .eq('course_id', courseId)
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      if (quizzesError) throw quizzesError;

      // 5️⃣ Fetch each quiz’s latest attempt
      const quizzesWithProgress = await Promise.all(
        (quizzesData || []).map(async (quiz) => {
          const { data: attempts } = await supabase
            .from('quiz_attempts')
            .select('score, total_marks, percentage')
            .eq('quiz_id', quiz.id)
            .eq('student_id', profile.id)
            .not('completed_at', 'is', null)
            .order('completed_at', { ascending: false })
            .limit(1);

          const latestAttempt = attempts?.[0];

          return {
            ...quiz,
            _userProgress: latestAttempt
              ? {
                  completed: true,
                  score: latestAttempt.score,
                  percentage: latestAttempt.percentage,
                }
              : {
                  completed: false,
                  score: 0,
                  percentage: 0,
                },
          };
        })
      );

      setQuizzes(quizzesWithProgress);
    } catch (error) {
      console.error('Error fetching course details:', error);
      toast({
        title: 'Error',
        description: 'Failed to load course details',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleUnenroll = async () => {
    if (!enrollmentId) return;

    try {
      const { error } = await supabase
        .from('course_enrollments')
        .delete()
        .eq('id', enrollmentId);

      if (error) throw error;

      toast({
        title: 'Success',
        description: 'You have been unenrolled from this course',
      });

      window.location.href = '/browse-courses';
    } catch (error) {
      console.error('Error unenrolling:', error);
      toast({
        title: 'Error',
        description: 'Failed to unenroll from course',
        variant: 'destructive',
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <h3 className="text-lg font-semibold mb-2">Course not found</h3>
            <p className="text-muted-foreground mb-4">
              The course you're looking for doesn't exist or you don't have access to it.
            </p>
            <Link to="/browse-courses">
              <Button>Browse Courses</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const completedQuizzes = quizzes.filter((q) => q._userProgress?.completed).length;
  const progressPercentage =
    quizzes.length > 0 ? (completedQuizzes / quizzes.length) * 100 : 0;

  const getEmbeddableUrl = (url: string) => {
    if (!url) return "";
    if (url.includes("drive.google.com")) {
      return url.replace(/\/view(\?usp=sharing)?$/, "/preview").replace("/view?", "/preview?");
    }
    return url;
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link to="/my-courses">
          <Button variant="outline" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-bold">{course.title}</h1>
          <p className="text-muted-foreground">
            {course.course_code} • Instructor: {course.profiles?.full_name || "Mohanapriya K."}
          </p>
        </div>
        <Button variant="outline" onClick={handleUnenroll}>
          <LogOut className="h-4 w-4 mr-2" /> Unenroll
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Course Description</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              {course.description || 'No description provided for this course.'}
            </p>
            {course.pdf_link && (
              <div className="pt-4 border-t">
                <h4 className="font-semibold text-sm mb-2 text-slate-800">Course Syllabus & Material:</h4>
                <a
                  href={course.pdf_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center text-sm font-semibold text-indigo-600 hover:text-indigo-800 hover:underline gap-1.5"
                >
                  <FileText className="h-4 w-4" />
                  View Syllabus Document (PDF)
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span>Quiz Completion</span>
                <span>
                  {completedQuizzes}/{quizzes.length}
                </span>
              </div>
              <Progress value={progressPercentage} className="h-2" />
            </div>
            <div className="text-sm text-muted-foreground">
              <p>{materials.length} materials available</p>
              <p>{quizzes.length} quizzes published</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Content Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Course Materials */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Course Materials ({materials.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {materials.length === 0 ? (
              <p className="text-muted-foreground">No materials available yet</p>
            ) : (
              <div className="space-y-3">
                {materials.map((material) => (
                  <div key={material.id} className="border rounded-lg p-4 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h4 className="font-semibold text-base">{material.title}</h4>
                          <a href={material.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors text-xs font-medium">
                            Open in Google Drive
                          </a>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1.5">
                          {material.description}
                        </p>
                        <div className="text-xs text-muted-foreground mt-2">
                          {material.file_size > 0 ? `${(material.file_size / 1024 / 1024).toFixed(2)} MB` : 'External Resource'} • Uploaded{' '}
                          {new Date(material.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setViewingMaterialId(viewingMaterialId === material.id ? null : material.id)}
                        >
                          {viewingMaterialId === material.id ? 'Close' : 'Read Inline'}
                        </Button>
                        <Button size="sm" asChild>
                          <a
                            href={material.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        </Button>
                      </div>
                    </div>
                    
                    {viewingMaterialId === material.id && (
                      <div className="mt-4 border rounded-lg overflow-hidden h-[450px] bg-slate-100">
                        <object
                          data={getEmbeddableUrl(material.file_url)}
                          type="application/pdf"
                          className="w-full h-full"
                        >
                          <iframe
                            src={getEmbeddableUrl(material.file_url)}
                            className="w-full h-full"
                            title={material.title}
                            frameBorder="0"
                          />
                        </object>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Course Quizzes */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5" />
              Available Quizzes ({quizzes.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {quizzes.length === 0 ? (
              <p className="text-muted-foreground">No quizzes published yet</p>
            ) : (
              <div className="space-y-3">
                {quizzes.map((quiz) => (
                  <div key={quiz.id} className="border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <h4 className="font-medium">{quiz.title}</h4>
                        <p className="text-sm text-muted-foreground">
                          {quiz.description}
                        </p>
                      </div>
                      {quiz._userProgress?.completed && (
                        <div className="text-sm font-medium text-green-600">
                          {quiz._userProgress.percentage}%
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-muted-foreground mb-3">
                      {quiz.total_marks} marks •{' '}
                      {quiz.time_limit ? `${quiz.time_limit} minutes` : 'No time limit'}
                    </div>

                    {quiz._userProgress?.completed ? (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={`/student/quiz/${quiz.id}`}>Retake Quiz</Link>
                      </Button>
                    ) : (
                      <Button size="sm" asChild>
                        <Link to={`/student/quiz/${quiz.id}`}>
                          <PlayCircle className="h-4 w-4 mr-2" /> Start Quiz
                        </Link>
                      </Button>
                    )}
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

export default StudentCourse;
