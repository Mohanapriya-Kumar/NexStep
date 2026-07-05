import { NavLink, useLocation } from "react-router-dom";
import {
  BookOpen,
  GraduationCap,
  FileText,
  ClipboardList,
  BarChart3,
  Settings,
  Home,
  Users,
  PlusCircle,
  CalendarCheck2, // ✅ Icon for Productivity Hub
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/useAuth";

export function AppSidebar() {
  const { open } = useSidebar();
  const location = useLocation();
  const { profile } = useAuth();
  const currentPath = location.pathname;

  const isActive = (path: string) => currentPath === path;
  const getNavCls = ({ isActive }: { isActive: boolean }) =>
    isActive ? "bg-primary text-primary-foreground" : "";

  // ✅ Teacher menu items (students removed)
  const teacherItems = [
    { title: "Dashboard", url: "/", icon: Home },
    { title: "My Courses", url: "/courses", icon: BookOpen },
    { title: "Create Course", url: "/create-course", icon: PlusCircle },
    { title: "Analytics", url: "/analytics", icon: BarChart3 },
    { title: "Productivity Hub", url: "/tools/productivity", icon: CalendarCheck2 },
  ];

  // ✅ Student menu items
  const studentItems = [
    { title: "Dashboard", url: "/", icon: Home },
    { title: "Available Courses", url: "/browse-courses", icon: BookOpen },
    { title: "My Courses", url: "/my-courses", icon: GraduationCap },
    { title: "Analytics", url: "/analytics", icon: BarChart3 },
    { title: "Productivity Hub", url: "/tools/productivity", icon: CalendarCheck2 },
  ];

  const items = profile?.role === "teacher" ? teacherItems : studentItems;

  return (
    <Sidebar className={!open ? "w-14" : "w-60"} collapsible="icon">
      <SidebarHeader className="border-b px-4 py-3 bg-slate-900 text-slate-100 flex flex-row items-center gap-2 overflow-hidden">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-600 text-white font-extrabold text-lg flex-shrink-0">
          N
        </div>
        {open && (
          <div className="flex flex-col min-w-0">
            <span className="font-bold text-sm tracking-wide truncate">NexStep</span>
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-wide text-muted-foreground">
            {profile?.role === "teacher" ? "Teaching" : "Learning"}
          </SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end={item.url === "/"}
                      className={getNavCls}
                    >
                      <item.icon className="h-4 w-4" />
                      {open && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t p-3 bg-slate-950 text-slate-400 text-center">
        {open ? (
          <div className="text-[9px] truncate">
            NexStep
          </div>
        ) : (
          <div className="text-[10px] font-bold text-indigo-500">
            NS
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
