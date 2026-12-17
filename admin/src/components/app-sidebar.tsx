"use client";

import {
  ClipboardCheck,
  Home,
  LogOut,
  Settings,
  UserRoundPen,
  UserSearch,
  Inbox,
  Boxes,
  ShieldUser,
  ChevronDown,
  ClipboardList,
  CircleFadingPlusIcon,
  ChartLine,
  Calendar,
  FileText,
  MessageSquare,
  Briefcase,
  ListChecks,
  Receipt,
} from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import Logo from "./../../public/Logo.jpg";

type ChildItem = {
  title: string;
  url: string;
  icon: any;
};

type MenuItem = {
  title: string;
  icon: any;
  url?: string;
  children?: ChildItem[];
  newTab?: boolean;
};

const allItems: MenuItem[] = [
  { title: "Execution Dashboard", icon: Home, url: "/" },
  { title: "Leads Dashboard", url: "/dashboard/prospects", icon: UserSearch },
  { title: "Leads", url: "/dashboard/prospects/tables", icon: UserSearch },
  { title: "Enquiries", url: "/dashboard/enquiries", icon: Inbox },
  { title: "Parameter Areas", url: "/practice-areas", icon: Briefcase },
  { title: "Website Analytics", url: "/dashboard/website-analytics", icon: ChartLine },
  { title: "Opportunities Dashboard", url: "/dashboard/opportunities", icon: ClipboardList },
  { title: "Opportunities", url: "/dashboard/opportunities/tables", icon: ClipboardList },
  { title: "Execution Agent", url: "/agent", icon: UserRoundPen },
  { title: "Client Advisor", url: "/dashboard/agent", icon: UserRoundPen },
  { title: "Client", url: "/client", icon: UserSearch },
  { title: "Task", url: "/my-task", icon: ClipboardCheck },
  { title: "Timesheet", url: "/timesheet", icon: Calendar },
  { title: "Day Tracker", url: "/daily-tracker", icon: ListChecks },
  { title: "Services", url: "/task_category", icon: Boxes },
  { title: "Retainership", url: "/retainership", icon: Boxes },
  { title: "Request Quote", url: "/request-quote", icon: FileText },
  { title: "Billing Module", url: "/invoices", icon: Receipt },
  { title: "Lead Source", url: "/lead_source", icon: CircleFadingPlusIcon },
  { title: "WhatsApp", url: "/whatsapp", icon: MessageSquare, newTab: true },
  { title: "Admin", url: "/admin", icon: ShieldUser },
  { title: "My Diary", url: "/my-diary", icon: UserRoundPen },
  { title: "Settings", url: "/setting", icon: Settings },
  // Deleted clients, agents and client advisors are tabs on their list pages;
  // /deleted-client, /deleted-agent and /dashboard/deleted-advisor still
  // resolve for existing links but no longer need their own entries here.
];

// Website requests and what the website asks for: enquiries from the client
// portal and landing page, and the parameter areas (website practice areas)
// offered along with their parameters, and visits recorded by the website.
const WEBSITE_PANEL = ["Enquiries", "Parameter Areas", "Website Analytics"];

// Split items into panels
const agentPanelItems = allItems.filter(
  (item) => ![...WEBSITE_PANEL, "Leads", "Advisor Agent", "Opportunities Dashboard", "Client Advisor", "Leads Dashboard", "Opportunities", "Lead Source", "My Diary", "Settings"].includes(item.title)
);
const salesPanelItems = allItems.filter((item) =>
  ["Advisor Agent", "Leads", "Opportunities", "Opportunities Dashboard", "Client Advisor", "Leads Dashboard", "Lead Source"].includes(item.title)
);
const websitePanelItems = allItems.filter((item) => WEBSITE_PANEL.includes(item.title));

const settingsPanelItems = allItems.filter((item) => item.title === "Settings" || item.title === "My Diary");

export function AppSidebar() {
  const pathname = usePathname();
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({});
  const { setOpenMobile, isMobile } = useSidebar();

  useEffect(() => {
    allItems.forEach((item) => {
      if (item.children?.some((child) => pathname.startsWith(child.url))) {
        setOpenMenus((prev) => ({
          ...prev,
          [item.title]: true,
        }));
      }
    });
  }, [pathname]);

  const toggleMenu = (title: string) => {
    setOpenMenus((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
      window.location.replace("/login");
    } catch {
      window.location.replace("/login");
    } finally {
      setShowLogoutDialog(false);
    }
  };

  const renderItems = (items: MenuItem[]) =>
    items.map((item) => {
      const isParentActive =
        item.children?.some((c) => pathname.startsWith(c.url)) || pathname === item.url;

      return (
        <SidebarMenuItem key={item.title}>
          {item.children ? (
            <>
              <button
                onClick={() => toggleMenu(item.title)}
                className={`flex w-full items-center justify-between  p-2 rounded-md transition ${isParentActive ? "" : "hover:bg-white hover:text-primary"
                  }`}
              >
                <div className="flex items-center gap-2">
                  <item.icon className="w-5 h-5" />
                  <span className="text-[16px]">{item.title}</span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 transition-transform ${openMenus[item.title] ? "rotate-180" : ""
                    }`}
                />
              </button>

              {openMenus[item.title] && (
                <div className="ml-7 mt-1 space-y-1">
                  {item.children.map((child) => {
                    const isActive = pathname === child.url;
                    return (
                      <SidebarMenuButton key={child.url} asChild>
                        <Link
                          href={child.url}
                          onClick={() => isMobile && setOpenMobile(false)}
                          className={`block px-3 py-2 text-[16px] my-2 rounded-md transition ${isActive ? "bg-white text-primary" : "hover:bg-white hover:text-primary"
                            }`}
                        >
                          <child.icon className="w-5 h-5" />
                          {child.title}
                        </Link>
                      </SidebarMenuButton>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <SidebarMenuButton asChild>
              <Link
                href={item.url!}
                onClick={() => isMobile && setOpenMobile(false)}
                target={item.newTab ? "_blank" : undefined}
                rel={item.newTab ? "noreferrer" : undefined}
                className={`flex items-center gap-2 ${pathname === item.url ? "bg-white text-primary" : ""
                  }`}
              >
                <item.icon className="w-5 h-5" />
                <span className="text-[16px]">{item.title}</span>
              </Link>
            </SidebarMenuButton>
          )}
        </SidebarMenuItem>
      );
    });

  return (
    <>
      <Sidebar className="hidden shrink-0 md:flex">
        <SidebarContent>

          <SidebarGroup>
            <SidebarGroupLabel className="mt-2.5">
              <Image src={Logo} alt="logo" />
            </SidebarGroupLabel>
            <SidebarGroupLabel className=" mt-8 text-[16px] text-white py-5 px-3 -ml-4 rounded-none border-b border-t border-white font-medium ">
              Agent Panel
            </SidebarGroupLabel>
            <SidebarGroupContent >
              <SidebarMenu className="mt-2">
                {renderItems(agentPanelItems)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel className=" text-[16px] text-white py-5 px-3 -ml-4  rounded-none border-b border-t border-white font-medium ">
              Sales Panel
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="mt-2">
                {renderItems(salesPanelItems)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel className=" text-[16px] text-white py-5 px-3 -ml-4  rounded-none border-b border-t border-white font-medium ">
              BusinessPlus Panel
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="mt-2">
                {renderItems(websitePanelItems)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel className=" text-[16px] text-white py-5 px-3 -ml-4  rounded-none border-b border-t border-white font-medium ">
              Admin Settings
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="mt-2">
                {renderItems(settingsPanelItems)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => setShowLogoutDialog(true)}
                className="flex items-center gap-2 mb-4 text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-5 h-5" />
                <span className="text-[16px] font-semibold">Logout</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <AlertDialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Logout</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to logout?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout} className="bg-red-600 hover:bg-red-700">
              Logout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
