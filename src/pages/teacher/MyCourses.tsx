import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { BookOpen, Users, ClipboardList, Plus, Calendar } from 'lucide-react';

interface Course {
  id: string;
  title: string;
  description: string;
  course_code: string;
  created_at: string;
  _count?: {
    enrollments: number;
    quizzes: number;
  };
}

const MOCK_TEACHER_COURSES: Course[] = [
  {
    id: "course-1",
    title: "Introduction to Computer Science",
    course_code: "CS101",
    description: "Learn foundational concepts of computer science including variables, algorithms, loops, and object-oriented programming using modern languages.",
    created_at: new Date(Date.now() - 3600000 * 24 * 5).toISOString(),
    _count: {
      enrollments: 12,
      quizzes: 4
    }
  },
  {
    id: "course-2",
    title: "Artificial Intelligence & Ethics",
    course_code: "AI202",
    description: "An overview of artificial intelligence systems, neural networks, machine learning algorithms, and critical ethical implications of deploying AI at scale.",
    created_at: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
    _count: {
      enrollments: 8,
      quizzes: 3
    }
  },
  {
    id: "course-3",
    title: "UX/UI Design Foundations",
    course_code: "UX105",
    description: "Understand layout systems, color theory, wireframing, interactive prototyping, and how to conduct meaningful user testing for web and mobile interfaces.",
    created_at: new Date(Date.now() - 3600000 * 24 * 1).toISOString(),
    _count: {
      enrollments: 14,
      quizzes: 5
    }
  }
];

const MyCourses = () => {
  const { profile } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile) {
      fetchCourses();
    }
  }, [profile]);

  const fetchCourses = async () => {
    if (!profile) return;

    try {
      const { data: coursesData, error } = await supabase
        .from('courses')
        .select('*')
        .eq('teacher_id', profile.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (!coursesData || coursesData.length === 0) {
        setCourses([]);
        return;
      }

      // Fetch counts for each course
      const coursesWithCounts = await Promise.all(
        (coursesData || []).map(async (course) => {
          const [enrollmentsResult, quizzesResult] = await Promise.all([
            supabase
              .from('course_enrollments')
              .select('id')
              .eq('course_id', course.id),
            supabase
              .from('quizzes')
              .select('id')
              .eq('course_id', course.id),
          ]);

          return {
            ...course,
            _count: {
              enrollments: enrollmentsResult.data?.length || 0,
              quizzes: quizzesResult.data?.length || 0,
            },
          };
        })
      );

      setCourses(coursesWithCounts);
    } catch (error) {
      console.error('Error fetching courses:', error);
      setCourses([]);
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
          <p className="text-muted-foreground">Manage your courses and track student progress</p>
        </div>
        <Link to="/create-course">
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Create Course
          </Button>
        </Link>
      </div>

      {courses.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <BookOpen className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No courses yet</h3>
            <p className="text-muted-foreground text-center mb-4">
              Create your first course to start teaching and managing students.
            </p>
            <Link to="/create-course">
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Create Your First Course
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => (
            <Card key={course.id} className="hover:shadow-md transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-lg">{course.title}</CardTitle>
                    <CardDescription className="font-mono text-sm">
                      {course.course_code}
                    </CardDescription>
                  </div>
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground mb-4 line-clamp-2">
                  {course.description || "No description provided"}
                </p>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{course._count?.enrollments || 0} students</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{course._count?.quizzes || 0} quizzes</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-4 text-sm text-muted-foreground">
                  <Calendar className="h-4 w-4" />
                  Created {new Date(course.created_at).toLocaleDateString()}
                </div>

                <Link to={`/course/${course.id}`}>
                  <Button className="w-full">Manage Course</Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyCourses;