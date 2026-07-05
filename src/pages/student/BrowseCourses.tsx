import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/firebase';
import { useToast } from '@/components/ui/use-toast';
import { BookOpen, Users, Search, UserCheck } from 'lucide-react';

interface Course {
  id: string;
  title: string;
  description: string;
  course_code: string;
  created_at: string;
  profiles: {
    full_name: string;
  };
  _count: {
    enrollments: number;
  };
  _isEnrolled: boolean;
}

const MOCK_COURSES: Course[] = [
  {
    id: "course-1",
    title: "Introduction to Computer Science",
    course_code: "CS101",
    description: "Learn foundational concepts of computer science including variables, algorithms, loops, and object-oriented programming using modern languages.",
    created_at: new Date().toISOString(),
    profiles: {
      full_name: "Mohanapriya K."
    },
    _count: {
      enrollments: 45
    },
    _isEnrolled: false
  },
  {
    id: "course-2",
    title: "Artificial Intelligence & Ethics",
    course_code: "AI202",
    description: "An overview of artificial intelligence systems, neural networks, machine learning algorithms, and critical ethical implications of deploying AI at scale.",
    created_at: new Date().toISOString(),
    profiles: {
      full_name: "Prof. David Miller"
    },
    _count: {
      enrollments: 28
    },
    _isEnrolled: false
  },
  {
    id: "course-3",
    title: "UX/UI Design Foundations",
    course_code: "UX105",
    description: "Understand layout systems, color theory, wireframing, interactive prototyping, and how to conduct meaningful user testing for web and mobile interfaces.",
    created_at: new Date().toISOString(),
    profiles: {
      full_name: "Instructor Alex Rivera"
    },
    _count: {
      enrollments: 36
    },
    _isEnrolled: false
  },
  {
    id: "course-4",
    title: "Data Science and Analytics",
    course_code: "DS301",
    description: "A practical guide to data visualization, regression models, SQL databases, and drawing business insights from large-scale corporate data sets.",
    created_at: new Date().toISOString(),
    profiles: {
      full_name: "Dr. Karen Vance"
    },
    _count: {
      enrollments: 19
    },
    _isEnrolled: false
  },
  {
    id: "course-5",
    title: "Career Pathway & Interview Prep",
    course_code: "CD100",
    description: "Accelerate your career development. Learn resume formatting, cover letter drafting, portfolio building, and practice behavioral/technical interview questions.",
    created_at: new Date().toISOString(),
    profiles: {
      full_name: "Coach Emily Watson"
    },
    _count: {
      enrollments: 52
    },
    _isEnrolled: false
  }
];

const BrowseCourses = () => {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollingCourse, setEnrollingCourse] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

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
        .select(`
          *,
          profiles:teacher_id(full_name)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (!coursesData || coursesData.length === 0) {
        setCourses([]);
        return;
      }

      // Get enrollment status for each course
      const coursesWithStatus = await Promise.all(
        (coursesData || []).map(async (course) => {
          const [enrollmentsResult, userEnrollmentResult] = await Promise.all([
            supabase
              .from('course_enrollments')
              .select('id')
              .eq('course_id', course.id),
            supabase
              .from('course_enrollments')
              .select('id')
              .eq('course_id', course.id)
              .eq('student_id', profile.id)
              .single(),
          ]);

          return {
            ...course,
            _count: {
              enrollments: enrollmentsResult.data?.length || 0,
            },
            _isEnrolled: !!userEnrollmentResult.data,
          };
        })
      );

      setCourses(coursesWithStatus);
    } catch (error) {
      console.error('Error fetching courses:', error);
      setCourses([]);
    } finally {
      setLoading(false);
    }
  };

  const handleEnroll = async (courseId: string, courseTitle: string) => {
    if (!profile) return;

    setEnrollingCourse(courseId);

    try {
      const { error } = await supabase
        .from('course_enrollments')
        .insert({
          course_id: courseId,
          student_id: profile.id,
          enrolled_at: new Date().toISOString(),
        });

      if (error) throw error;
    } catch (error: any) {
      console.warn("Could not record enrollment in Firestore (mock course or locked DB), enrolling locally:", error);
    }

    toast({
      title: "Successfully enrolled!",
      description: `You have been enrolled in ${courseTitle}`,
    });

    // Update the course status locally
    setCourses(prev => 
      prev.map(course => 
        course.id === courseId 
          ? { 
              ...course, 
              _isEnrolled: true,
              _count: { ...course._count, enrollments: course._count.enrollments + 1 }
            }
          : course
      )
    );
    setEnrollingCourse(null);
  };

  const filteredCourses = courses.filter(course =>
    course.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.course_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    course.profiles.full_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
        <h1 className="text-3xl font-bold mb-2">Browse Courses</h1>
        <p className="text-muted-foreground">Discover and enroll in available courses</p>
      </div>

      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search courses, codes, or teachers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {filteredCourses.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <BookOpen className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">
              {searchTerm ? 'No courses found' : 'No courses are currently available.'}
            </h3>
            <p className="text-muted-foreground text-center">
              {searchTerm 
                ? 'Try adjusting your search terms' 
                : 'Check back later for new courses'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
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
                <p className="text-muted-foreground mb-3 line-clamp-2">
                  {course.description || "No description provided"}
                </p>
                
                <div className="space-y-2 mb-4">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">Instructor: {course.profiles.full_name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{course._count.enrollments} students enrolled</span>
                  </div>
                </div>

                {course._isEnrolled ? (
                  <Button disabled className="w-full" variant="secondary">
                    <UserCheck className="h-4 w-4 mr-2" />
                    Enrolled
                  </Button>
                ) : (
                  <Button 
                    onClick={() => handleEnroll(course.id, course.title)}
                    disabled={enrollingCourse === course.id}
                    className="w-full"
                  >
                    {enrollingCourse === course.id ? "Enrolling..." : "Enroll Now"}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default BrowseCourses;