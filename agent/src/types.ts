export interface Prospect {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  phoneNumber?: string;
  address?: string;
  leadSourceId?: string | null;
  leadSource?: string;
  description?: string;
  dialCode: string;
  nextFollowUp?: string;
  lastFollowUp?: string;
  status: string; // e.g., New, Contacted, Qualified, Lost, Converted
  notes?: string;
  assignedTo?: string;
  createdByAgentId?: string;
  serviceId: string;
  createdByAgent?: {
    id: string;
    name: string;
    email: string;
  };
  amount?: string;
  assignedAgentId?: string;
  assignedAgent?: Agent;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
  service?: string;
}
export interface TaskCategory {
  id: string;
  name: string;
  description?: string;
  color: string;
  status: "pending" | "approved";
  createdAt: string;
  updatedAt: string;
  nextDueDate?: string;
  createdBy: string | null;
  createdByType?: "user" | "agent" | null;
  createdByRole?: "owner" | "admin" | null;
  createdById: string | null;
  approvedById?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedById?: string;
  currentPeriodStart?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  taskCount?: number;
  isOwner?: boolean;
  photo?: string;
  createdByUser?: {
    id: string;
    username: string;
    email: string;
  };
  createdByAgent?: {
    id: string;
    name: string;
    email: string;
  };
}
export interface Agent {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  secondaryPhoneNumber: string | null;
  agentType: string;
  executionAgentType?: string | null;
  advisorAgentType?: string | null;
  agentRole: "Execution Agent" | "Advisor Agent" | "Execution & Advisor Agent";
  barAssociationId: string;
  jurisdiction: string;
  specializations: string[];
  photo: string | null;
  superior: Agent | null;
  subordinates: Agent[];
  advisorSubordinates?: Agent[];
  canCreateTask?: boolean;
  status?: string;
}

export interface Client {
  id: string;
  clientType: string;
  email: string;
  phoneNumber: string;
  secondaryPhoneNumber: string | null;
  address: string | null;
  preferredCommunication: string | null;
  notes: string | null;
  firstName: string | null;
  lastName: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  idProofType: string | null;
  idProofNumber: string | null;
  organizationName: string | null;
  registrationNumber: string | null;
  entityType: string | null;
  incorporationDate: string | null;
  gstNumber: string | null;
  authorizedPersonName: string | null;
  designation: string | null;
  contactEmail: string | null;
  name?: string; // Added for API compatibility
  getDisplayName(): string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate?: string;
  progress?: number;
  followUpRequired?: boolean;
  followUpDuration?: string; // e.g., '24hr', '48hr', '1w', 'Working'
  followUpUntil?: string | null;

  statusCheckDuration?: string; // e.g., '24hr', '48hr', '1w', 'Working'
  completed?: boolean;
  recurring?: number; // Recurring in months (1-12), undefined/null means not recurring
  createdAt: string;
  updatedAt: string;
  client?: Client;
  createdBy: Agent;
  assignedTo?: Agent;
  active: boolean;
  category?: {
    id: string;
    name: string;
    description?: string;
    color: string;
    status: string;
  };
  comments?: Comment[];
  legislationId?: string; // Added to link tasks to legislations
  legislation?: {
    id: string;
    title: string;
    description?: string;
    status: string;
    createdAt: string;
    updatedAt: string;
  }; // Added legislation object to include detailed information
  triggerDate?: string; // Added triggerDate property to Task interface
  recurringType?: string;
  recurringWeekDays?: number[];
  lastCompletedDate?: string;
  nextDueDate?: string;
  currentPeriodStart?: string;
  holdDate?: string;
  holdReason?: string;
  holdUntil?: string;
}

export interface Comment {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  // Timesheet fields for task comments
  commentDate?: string; // The date when the comment/work was done (defaults to createdAt if not provided)
  startTime?: string; // Start time of the work session
  endTime?: string; // End time of the work session
  taskId?: string;
  prospectId?: string;
  opportunityId?: string;
  authorId: string;
  authorType: "USER" | "AGENT";
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  attachmentType?: string;
  attachments?: { name: string; url: string; size: number; type: string }[];
  user?: {
    id: string;
    username: string;
    email: string;
  };
  agent?: {
    id: string;
    name: string;
    email: string;
    photo?: string;
  };
}

export interface Retainership {
  id: string;
  name: string;
  description?: string;
  color: string;
  status: "pending" | "approved";
  createdAt: string;
  nextDueDate?: string;
  updatedAt: string;
  createdBy: string | null;
  createdByType?: "user" | "agent" | null;
  createdByRole?: "owner" | "admin" | null;
  createdById: string | null;
  approvedById?: string;
  approvedBy?: string;
  approvedAt?: string;
  holdDate?: string;
  holdReason?: string;
  holdUntil?: string;
  rejectedById?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  taskCount?: number;
  isOwner?: boolean;
  photo?: string;
  legislation: {
    id: string;
    title: string;
    description?: string;
    assignedAgent?: {
      id: string;
      currentPeriodStart?: string;
      name: string;
      email: string;
    };
  }[];
  createdByUser?: {
    id: string;
    username: string;
    email: string;
  };
  createdByAgent?: {
    id: string;
    name: string;
    email: string;
  };
  client?: Client;
}

export interface Legislation {
  id: string;
  title: string;
  description?: string;
  createdAt?: string;
  lastCompletedDate?: string | null;
  tasks?: Task[];
  assignedAgent?: {
    id: string;
    name: string;
    email: string;
  };
  client?: {
    id: string;
    name: string;
    email: string;
    phoneNumber?: string;
  };
  retainership?: {
    client?: {
      name: string;
      email: string;
      organizationName?: string; // Added for API compatibility
      clientType: string;
      firstName: string | null;
      lastName: string | null;
    };
  };
}
