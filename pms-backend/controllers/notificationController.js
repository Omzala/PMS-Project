const mongoose = require("mongoose");
const Task = require("../models/Task");
const KPI = require("../models/KPI");
const KRAssignment = require("../models/KRAssignment");
const User = require("../models/User");
const Department = require("../models/Department");
const ReviewWorkflow = require("../models/ReviewWorkflow");
const Notification = require("../models/Notification");
const { REVIEW_STAGE_TEMPLATES } = require("../config/reviewWorkflowConfig");

const normalizeObjectId = (value) => {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) {
    return value;
  }
  if (value._id) {
    return value._id instanceof mongoose.Types.ObjectId
      ? value._id
      : new mongoose.Types.ObjectId(value._id);
  }
  return new mongoose.Types.ObjectId(value);
};

const buildEmployeeName = (person) => {
  if (!person) return null;
  const first = person.firstName || "";
  const last = person.lastName || "";
  return `${first} ${last}`.trim();
};

const getKraTitle = (kraDoc) => {
  if (!kraDoc) return "KRA";
  if (typeof kraDoc === "string") return kraDoc;
  return kraDoc.name || kraDoc.title || "KRA";
};

const getKpiTitle = (kpiDoc) => {
  if (!kpiDoc) return "KPI";
  if (typeof kpiDoc === "string") return kpiDoc;
  return kpiDoc.name || kpiDoc.title || "KPI";
};

const formatDateLabel = (value) => {
  const safeDate = value ? new Date(value) : new Date();
  if (Number.isNaN(safeDate.getTime())) {
    return "N/A";
  }
  return safeDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const parseNotificationIds = (input) => {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map(String).map((id) => id.trim()).filter(Boolean);
  }
  if (typeof input === "string") {
    return [input.trim()].filter(Boolean);
  }
  return [];
};

const extractEntityId = (entity) => {
  if (!entity) return null;
  if (typeof entity === "string") return entity;
  if (entity instanceof mongoose.Types.ObjectId) return entity.toString();
  if (entity._id) return entity._id.toString();
  return null;
};

const buildKpiLookup = async (taskCollections = []) => {
  const idSet = new Set();
  taskCollections.flat().forEach((task) => {
    const taskKpiId = extractEntityId(task?.kpiId);
    if (taskKpiId) {
      idSet.add(taskKpiId);
    }
  });

  if (!idSet.size) return {};

  const kpiDocs = await KPI.find({ _id: { $in: Array.from(idSet) } })
    .select("name title")
    .lean();

  return kpiDocs.reduce((acc, doc) => {
    acc[doc._id.toString()] = doc;
    return acc;
  }, {});
};

const resolveKpiDoc = (task, kpiLookup = {}) => {
  if (task?.kpiId && typeof task.kpiId === "object") {
    return task.kpiId;
  }
  const rawId = extractEntityId(task?.kpiId);
  if (rawId && kpiLookup[rawId]) {
    return kpiLookup[rawId];
  }
  return null;
};

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const DEADLINE_WARNING_DAYS = 3;
const createNotificationPayload = ({
  id,
  type,
  category,
  title,
  timestamp,
  data = {},
  readSet,
}) => {
  return {
    id: String(id),
    type,
    category,
    title,
    timestamp: timestamp
      ? new Date(timestamp).toISOString()
      : new Date().toISOString(),
    read: readSet.has(String(id)),
    data,
  };
};

const getDeadlineStatus = (dueDate) => {
  if (!dueDate) return null;
  const due = new Date(dueDate).getTime();
  if (Number.isNaN(due)) return null;
  const now = Date.now();
  if (due < now) return "overdue";
  if (due - now <= DEADLINE_WARNING_DAYS * DAY_IN_MS) return "upcoming";
  return null;
};

const getNextDayLocalMidnight = (dateValue) => {
  if (!dateValue) return new Date();
  const baseDate = new Date(dateValue);
  if (Number.isNaN(baseDate.getTime())) return new Date();
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + 1,
    0,
    0,
    0,
    0
  );
};

const resolveDeadlineTimestamp = (dueDate, status) => {
  if (status === "overdue") {
    return getNextDayLocalMidnight(dueDate);
  }
  return dueDate || Date.now();
};

const STAGE_TEMPLATE_LOOKUP = REVIEW_STAGE_TEMPLATES.reduce((acc, stage) => {
  acc[stage.key] = stage;
  return acc;
}, {});

const normalizeStageName = (value = "") =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

const extractAcronym = (value = "") =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0].toLowerCase())
    .join("");

const NAMED_DEPARTMENT_STAGES = REVIEW_STAGE_TEMPLATES.filter(
  (stage) => stage.departmentStrategy === "named" && stage.departmentName
).map((stage) => ({
  key: stage.key,
  normalizedName: normalizeStageName(stage.departmentName),
}));

const getDepartmentStageKeysForUser = (user) => {
  if (!user?.departmentId?.name) {
    return [];
  }
  const deptName = user.departmentId.name;
  const normalizedDept = normalizeStageName(deptName);
  const deptAcronym = extractAcronym(deptName);

  return NAMED_DEPARTMENT_STAGES.filter((stage) => {
    const { normalizedName } = stage;
    if (!normalizedName) return false;
    if (normalizedDept.includes(normalizedName)) return true;
    if (normalizedName.includes(normalizedDept)) return true;
    if (deptAcronym && normalizedName === deptAcronym) return true;
    return false;
  }).map((stage) => stage.key);
};

const normalizeTimestamp = (value) => {
  if (!value) return new Date();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date();
  }
  return parsed;
};

const persistNotifications = async (ownerId, portal, notifications = []) => {
  if (!ownerId || !portal || !notifications.length) {
    return;
  }

  const uniqueByKey = new Map();
  notifications.forEach((notification) => {
    if (!notification?.id) return;
    const key = String(notification.id);
    if (!uniqueByKey.has(key)) {
      uniqueByKey.set(key, notification);
    }
  });

  const operations = Array.from(uniqueByKey.values()).map((notification) => ({
    updateOne: {
      filter: { owner: ownerId, key: String(notification.id) },
      update: {
        $setOnInsert: {
          owner: ownerId,
          portal,
          key: String(notification.id),
          type: notification.type,
          category: notification.category,
          title: notification.title,
          data: notification.data || {},
          timestamp: normalizeTimestamp(notification.timestamp),
        },
      },
      upsert: true,
    },
  }));

  if (!operations.length) return;

  try {
    await Notification.bulkWrite(operations, { ordered: false });
  } catch (error) {
    console.error("Persist notifications error:", error.message);
  }
};

const fetchPersistedNotifications = async (
  ownerId,
  portal,
  readSet,
  limit = 200
) => {
  if (!ownerId) return [];

  const records = await Notification.find({ owner: ownerId, portal })
    .sort({ timestamp: -1, createdAt: -1 })
    .limit(limit)
    .lean();

  return records.map((record) => ({
    id: record.key,
    type: record.type,
    category: record.category,
    title: record.title,
    timestamp: normalizeTimestamp(record.timestamp || record.createdAt).toISOString(),
    data: record.data || {},
    read: readSet.has(record.key),
  }));
};

const filterStageTimelineEvents = (timeline = [], stageKey, action) => {
  if (!stageKey) return [];
  return (timeline || []).filter((event) => {
    if (event.stageKey !== stageKey) return false;
    if (action && event.action !== action) return false;
    return true;
  });
};

const buildDepartmentStageNotifications = (
  workflows = [],
  stageKeys = [],
  readSet
) => {
  if (!stageKeys.length || !workflows.length) {
    return [];
  }

  const notifications = [];
  const keysSet = new Set(stageKeys);

  workflows.forEach((workflow) => {
    keysSet.forEach((stageKey) => {
      const stage = (workflow.stages || []).find((item) => item.key === stageKey);
      if (!stage || stage.status === "locked") {
        return;
      }

      const template = STAGE_TEMPLATE_LOOKUP[stageKey] || {};
      const stageLabel = stage.label || template.label || stageKey;
      const employeeName =
        buildEmployeeName(workflow.employee) ||
        workflow.employeeSnapshot?.fullName ||
        "Employee";

      const baseData = {
        reviewId: workflow._id.toString(),
        reviewTitle: workflow.title,
        stageKey,
        stageLabel,
        stageStatus: stage.status,
        employeeId: workflow.employee?._id?.toString(),
        employeeName,
        assignedUser: stage.assignedUser?.toString?.() || null,
        assignedUserName: stage.assignedUserName || null,
      };

      const unlockEvents = filterStageTimelineEvents(
        workflow.timeline,
        stageKey,
        "stage_unlocked"
      );

      if (unlockEvents.length === 0) {
        unlockEvents.push({
          at: workflow.createdAt || workflow.updatedAt || new Date(),
          stageKey,
          action: "stage_unlocked",
        });
      }

      unlockEvents.forEach((event) => {
        const eventTime = normalizeTimestamp(event.at);
        notifications.push(
          createNotificationPayload({
            id: `dept-stage-${stageKey}-ready-${workflow._id}-${eventTime.getTime()}`,
            type: "review_stage_ready",
            category: "Reviews",
            title: `${stageLabel} ready for ${employeeName}`,
            timestamp: eventTime,
            data: { ...baseData, action: "stage_unlocked" },
            readSet,
          })
        );
      });

      if (stage.status === "completed") {
        const submissionTime = normalizeTimestamp(
          stage.submittedAt ||
          filterStageTimelineEvents(workflow.timeline, stageKey, "submitted")[0]?.at ||
          workflow.updatedAt
        );

        notifications.push(
          createNotificationPayload({
            id: `dept-stage-${stageKey}-submitted-${workflow._id}-${submissionTime.getTime()}`,
            type: "review_stage_completed",
            category: "Reviews",
            title: `${stageLabel} submitted for ${employeeName}`,
            timestamp: submissionTime,
            data: {
              ...baseData,
              submittedBy: stage.submittedByName || null,
              submissionNote: stage.submissionNote || null,
            },
            readSet,
          })
        );
      }
    });
  });

  return notifications;
};

const buildAdminReviewNotifications = (reviews = [], readSet) => {
  if (!reviews.length) {
    return [];
  }

  return reviews.map((workflow) => {
    const employeeName =
      buildEmployeeName(workflow.employee) ||
      workflow.employeeSnapshot?.fullName ||
      "Employee";
    const departmentName =
      workflow.employeeSnapshot?.departmentName ||
      workflow.department?.name ||
      "Department";
    const completedAt =
      workflow.completedAt || workflow.updatedAt || workflow.createdAt;

    return createNotificationPayload({
      id: `admin-review-completed-${workflow._id}`,
      type: "review_completed",
      category: "Reviews",
      title: `${employeeName}'s review finalized`,
      timestamp: completedAt,
      data: {
        reviewId: workflow._id.toString(),
        employeeId:
          workflow.employee?._id?.toString() ||
          workflow.employeeSnapshot?.employeeId ||
          null,
        employeeName,
        departmentId:
          workflow.department?._id?.toString() ||
          (typeof workflow.department === "string"
            ? workflow.department
            : null),
        departmentName,
        periodLabel: workflow.periodLabel || null,
        completedAt,
      },
      readSet,
    });
  });
};

const getHodNotifications = async (req, res) => {
  try {
    const managedDepartmentIds = new Set();
    const userDepartmentId = normalizeObjectId(req.user?.departmentId);
    if (userDepartmentId) {
      managedDepartmentIds.add(userDepartmentId.toString());
    }

    if (req.user?._id) {
      const departments = await Department.find({ hodId: req.user._id }).distinct("_id");
      departments.forEach((deptId) => managedDepartmentIds.add(deptId.toString()));
    }

    if (!managedDepartmentIds.size) {
      return res.status(400).json({
        success: false,
        message: "Department information is required to fetch notifications.",
      });
    }

    const departmentIds = Array.from(managedDepartmentIds).map((id) =>
      normalizeObjectId(id)
    );

    const departmentFilter =
      departmentIds.length === 1
        ? { departmentId: departmentIds[0] }
        : { departmentId: { $in: departmentIds } };

    const employees = await User.find(departmentFilter).select(
      "firstName lastName departmentId"
    );
    const employeeIds = employees.map((employee) => employee._id);

    const readNotifications = new Set(
      (req.user?.readNotifications || []).map((value) => value.toString())
    );

    const departmentStageKeys = getDepartmentStageKeysForUser(req.user);

    const [kraAssignments, approvalTasks, reviewWorkflows, stageWorkflows] = await Promise.all([
      employeeIds.length
        ? KRAssignment.find({ employeeId: { $in: employeeIds } })
          .sort({ createdAt: -1 })
          .limit(100)
          .populate("employeeId", "firstName lastName")
          .populate("kraId", "name title")
          .populate("assignedBy", "firstName lastName")
          .lean()
        : [],
      employeeIds.length
        ? Task.find({
          assignedTo: { $in: employeeIds },
          status: "Completed",
          approvalStatus: "Pending",
        })
          .sort({ updatedAt: -1 })
          .limit(100)
          .populate("assignedTo", "firstName lastName")
          .populate("kraId", "name title")
          .populate("kpiId", "name title")
          .lean()
        : [],
      employeeIds.length
        ? ReviewWorkflow.find({
          employee: { $in: employeeIds },
          status: { $in: ["in_progress", "waiting", "completed"] },
        })
          .sort({ updatedAt: -1 })
          .limit(100)
          .populate("employee", "firstName lastName")
          .lean()
        : [],
      departmentStageKeys.length
        ? ReviewWorkflow.find({
          stages: {
            $elemMatch: {
              key: { $in: departmentStageKeys },
              status: { $ne: "locked" },
            },
          },
        })
          .sort({ updatedAt: -1 })
          .limit(150)
          .populate("employee", "firstName lastName departmentId")
          .select("title employee employeeSnapshot stages timeline updatedAt createdAt")
          .lean()
        : [],
    ]);

    const hodKpiLookup = await buildKpiLookup([approvalTasks]);

    const notifications = [];

    kraAssignments.forEach((assignment) => {
      const kraName = getKraTitle(assignment.kraId);
      const employeeName = buildEmployeeName(assignment.employeeId) || "Employee";
      const baseData = {
        employeeId: assignment.employeeId?._id?.toString(),
        employeeName,
        kraId: assignment.kraId?._id?.toString(),
        kraName,
        dueDate: assignment.dueDate,
      };

      notifications.push(
        createNotificationPayload({
          id: `hod-kra-${assignment._id}`,
          type: "kra_assigned_employee",
          category: "KRAs",
          title: `Assigned ${kraName} to ${employeeName}`,
          timestamp: assignment.createdAt,
          data: baseData,
          readSet: readNotifications,
        })
      );

      const deadlineStatus = getDeadlineStatus(assignment.dueDate);
      if (deadlineStatus === "overdue") {
        notifications.push(
          createNotificationPayload({
            id: `hod-kra-overdue-${assignment._id}`,
            type: "kra_overdue",
            category: "KRAs",
            title: `"${kraName}" for ${employeeName} is overdue`,
            timestamp: resolveDeadlineTimestamp(assignment.dueDate, deadlineStatus),
            data: baseData,
            readSet: readNotifications,
          })
        );
      }
    });

    approvalTasks.forEach((task) => {
      const employeeName = buildEmployeeName(task.assignedTo) || "Employee";
      const taskTitle = task.name || "Task";
      const resolvedKpi = resolveKpiDoc(task, hodKpiLookup);
      const assignerId = task.assignedBy
        ? task.assignedBy._id?.toString()
        : null;
      if (assignerId && assignerId === task.assignedTo?._id?.toString()) {
        return;
      }
      notifications.push(
        createNotificationPayload({
          id: `hod-task-approval-${task._id}`,
          type: "task_approval_request",
          category: "Tasks",
          title: `Approval requested for "${taskTitle}" by ${employeeName}`,
          timestamp: task.updatedAt || task.createdAt,
          data: {
            taskId: task._id.toString(),
            taskTitle,
            employeeName,
            kraName: getKraTitle(task.kraId),
            kpiName: getKpiTitle(resolvedKpi) || task.kpiSnapshotName || "KPI",
          },
          readSet: readNotifications,
        })
      );
    });

    const recentReviewThreshold = Date.now() - 30 * 24 * 60 * 60 * 1000;

    reviewWorkflows.forEach((workflow) => {
      const employeeName = buildEmployeeName(workflow.employee) || "Employee";

      // 1. Review Assigned (New Cycle)
      if (
        workflow.createdAt &&
        new Date(workflow.createdAt).getTime() >= recentReviewThreshold
      ) {
        notifications.push(
          createNotificationPayload({
            id: `hod-review-assigned-${workflow._id}`,
            type: "review_assigned",
            category: "Reviews",
            title: `Review assigned for ${employeeName}`,
            timestamp: workflow.createdAt,
            data: {
              reviewId: workflow._id.toString(),
              reviewTitle: workflow.title,
              employeeName,
            },
            readSet: readNotifications,
          })
        );
      }

      // 2. Final Rating Generated (Completed)
      if (
        workflow.status === "completed" &&
        workflow.completedAt &&
        new Date(workflow.completedAt).getTime() >= recentReviewThreshold
      ) {
        notifications.push(
          createNotificationPayload({
            id: `hod-review-completed-${workflow._id}`,
            type: "review_completed",
            category: "Reviews",
            title: `Final rating generated for ${employeeName}`,
            timestamp: workflow.completedAt,
            data: {
              reviewId: workflow._id.toString(),
              reviewTitle: workflow.title,
              employeeName,
            },
            readSet: readNotifications,
          })
        );
      }
    });

    notifications.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    await persistNotifications(req.user._id, "hod", notifications);
    const storedNotifications = await fetchPersistedNotifications(
      req.user._id,
      "hod",
      readNotifications
    );

    res.json({ success: true, notifications: storedNotifications });
  } catch (error) {
    console.error("Fetch HOD notifications error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch notifications at this time.",
      error: error.message,
    });
  }
};

const getAdminNotifications = async (req, res) => {
  try {
    const readNotifications = new Set(
      (req.user?.readNotifications || []).map((value) => value.toString())
    );

    const completedReviews = await ReviewWorkflow.find({
      status: "completed",
    })
      .sort({ completedAt: -1, updatedAt: -1 })
      .limit(200)
      .populate("employee", "firstName lastName departmentId")
      .populate("department", "name")
      .lean();

    const notifications = buildAdminReviewNotifications(
      completedReviews,
      readNotifications
    );

    await persistNotifications(req.user._id, "admin", notifications);
    const storedNotifications = await fetchPersistedNotifications(
      req.user._id,
      "admin",
      readNotifications
    );

    res.json({ success: true, notifications: storedNotifications });
  } catch (error) {
    console.error("Fetch admin notifications error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch admin notifications at this time.",
      error: error.message,
    });
  }
};

const getEmployeeNotifications = async (req, res) => {
  try {
    const employeeId = req.user?._id;
    if (!employeeId) {
      return res.status(401).json({
        success: false,
        message: "Unable to determine the current employee.",
      });
    }

    const readNotifications = new Set(
      (req.user?.readNotifications || []).map((value) => value.toString())
    );
    const now = Date.now();
    const recentThreshold = now - 30 * DAY_IN_MS;

    const [assignments, tasks, reviewWorkflows] = await Promise.all([
      KRAssignment.find({ employeeId })
        .sort({ createdAt: -1 })
        .limit(100)
        .populate("kraId", "name title")
        .populate("assignedBy", "firstName lastName")
        .lean(),
      Task.find({ assignedTo: employeeId })
        .sort({ updatedAt: -1 })
        .limit(100)
        .populate("assignedBy", "firstName lastName")
        .populate("reassignedBy", "firstName lastName")
        .populate("kraId", "name title")
        .populate("kpiId", "name title")
        .lean(),
      ReviewWorkflow.find({
        employee: employeeId,
        status: { $in: ["in_progress", "waiting"] },
      })
        .sort({ updatedAt: -1 })
        .limit(50)
        .populate("createdBy", "firstName lastName")
        .lean(),
    ]);
    const employeeKpiLookup = await buildKpiLookup([tasks]);

    const notifications = [];

    assignments.forEach((assignment) => {
      const kraName = getKraTitle(assignment.kraId);
      const managerName = buildEmployeeName(assignment.assignedBy) || "Manager";
      const baseData = {
        kraId: assignment.kraId?._id?.toString(),
        kraName,
        assignedBy: managerName,
        dueDate: assignment.dueDate,
      };
      notifications.push(
        createNotificationPayload({
          id: `emp-kra-${assignment._id}`,
          type: "kra_assigned",
          category: "KRAs",
          title: `${kraName} assigned by ${managerName}`,
          timestamp: assignment.createdAt,
          data: baseData,
          readSet: readNotifications,
        })
      );

      const deadlineStatus = getDeadlineStatus(assignment.dueDate);
      if (deadlineStatus === "overdue") {
        const dueLabel = formatDateLabel(assignment.dueDate);
        const title =
          deadlineStatus === "overdue"
            ? `"${kraName}" is overdue`
            : `"${kraName}" due on ${dueLabel}`;
        notifications.push(
          createNotificationPayload({
            id: `emp-kra-deadline-${assignment._id}-${deadlineStatus}`,
            type: `kra_deadline_${deadlineStatus}`,
            category: "KRAs",
            title,
            timestamp: resolveDeadlineTimestamp(assignment.dueDate, deadlineStatus),
            data: { ...baseData, deadlineStatus },
            readSet: readNotifications,
          })
        );
      }
    });

    tasks.forEach((task) => {
      const taskTitle = task.name || "Task";
      const resolvedKpi = resolveKpiDoc(task, employeeKpiLookup);
      const taskData = {
        taskId: task._id.toString(),
        taskTitle,
        kraId: task.kraId?._id?.toString(),
        kraName: getKraTitle(task.kraId),
        kpiId: extractEntityId(task.kpiId),
        kpiName: getKpiTitle(resolvedKpi) || task.kpiSnapshotName || "KPI",
        dueDate: task.dueDate,
      };
      const assignerId = task.assignedBy?._id?.toString();
      const assignerName = buildEmployeeName(task.assignedBy) || "Manager";
      const isSelfCreated =
        !assignerId || assignerId === employeeId.toString();

      if (task.createdAt && new Date(task.createdAt).getTime() >= recentThreshold) {
        if (!isSelfCreated) {
          notifications.push(
            createNotificationPayload({
              id: `emp-task-created-${task._id}`,
              type: "task_assigned_manager",
              category: "Tasks",
              title: `Task "${taskTitle}" assigned by ${assignerName}`,
              timestamp: task.createdAt,
              data: {
                ...taskData,
                assignedBy: assignerName,
              },
              readSet: readNotifications,
            })
          );
        }
      }

      if (task.reassignedAt) {
        const reassignTime = new Date(task.reassignedAt).getTime();
        if (!Number.isNaN(reassignTime) && reassignTime >= recentThreshold) {
          const reassignerName =
            buildEmployeeName(task.reassignedBy) || "Manager";
          notifications.push(
            createNotificationPayload({
              id: `emp-task-reassign-${task._id}-${reassignTime}`,
              type: "task_reassigned",
              category: "Tasks",
              title: `"${taskTitle}" reassigned by ${reassignerName}`,
              timestamp: task.reassignedAt,
              data: {
                ...taskData,
                reassignedBy: reassignerName,
                reassignComment: task.reviewComment || "No comments provided",
              },
              readSet: readNotifications,
            })
          );
        }
      }

      const taskDeadlineStatus = getDeadlineStatus(task.dueDate);
      if (taskDeadlineStatus) {
        const dueLabel = formatDateLabel(task.dueDate);
        const title =
          taskDeadlineStatus === "overdue"
            ? `"${taskTitle}" for ${taskData.kpiName || "a KPI"} is overdue`
            : `"${taskTitle}" due on ${dueLabel}`;
        notifications.push(
          createNotificationPayload({
            id: `emp-task-deadline-${task._id}-${taskDeadlineStatus}`,
            type: `task_deadline_${taskDeadlineStatus}`,
            category: "Tasks",
            title,
            timestamp: resolveDeadlineTimestamp(task.dueDate, taskDeadlineStatus),
            data: { ...taskData, deadlineStatus: taskDeadlineStatus },
            readSet: readNotifications,
          })
        );
      }
    });

    reviewWorkflows.forEach((workflow) => {
      const employeeStage = (workflow.stages || []).find(
        (stage) => stage.key === "employee"
      );
      if (
        employeeStage &&
        ["pending", "in_progress"].includes(employeeStage.status)
      ) {
        const assignerName = buildEmployeeName(workflow.createdBy) || "Manager";
        notifications.push(
          createNotificationPayload({
            id: `emp-review-${workflow._id}`,
            type: "review_assigned",
            category: "Reviews",
            title: `Self-evaluation assigned for ${workflow.title}`,
            timestamp: workflow.updatedAt || workflow.createdAt,
            data: {
              reviewId: workflow._id.toString(),
              reviewTitle: workflow.title,
              assignedBy: assignerName,
            },
            readSet: readNotifications,
          })
        );
      }
    });

    notifications.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    await persistNotifications(employeeId, "employee", notifications);
    const storedNotifications = await fetchPersistedNotifications(
      employeeId,
      "employee",
      readNotifications
    );

    res.json({ success: true, notifications: storedNotifications });
  } catch (error) {
    console.error("Fetch employee notifications error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch notifications at this time.",
      error: error.message,
    });
  }
};

const markNotificationsRead = async (req, res) => {
  const notificationIds = parseNotificationIds(
    req.body.notificationIds || req.body.notificationId
  );

  if (!notificationIds.length) {
    return res.status(400).json({
      success: false,
      message: "Provide at least one notificationId to mark as read.",
    });
  }

  try {
    await User.findByIdAndUpdate(
      req.user._id,
      { $addToSet: { readNotifications: { $each: notificationIds } } },
      { new: true }
    );

    res.json({ success: true, notificationIds });
  } catch (error) {
    console.error("Mark notifications read error:", error);
    res.status(500).json({ success: false, message: "Unable to mark notifications as read." });
  }
};

const markNotificationsUnread = async (req, res) => {
  const notificationIds = parseNotificationIds(
    req.body.notificationIds || req.body.notificationId
  );

  if (!notificationIds.length) {
    return res.status(400).json({
      success: false,
      message: "Provide at least one notificationId to mark as unread.",
    });
  }

  try {
    await User.findByIdAndUpdate(
      req.user._id,
      { $pull: { readNotifications: { $in: notificationIds } } },
      { new: true }
    );

    res.json({ success: true, notificationIds });
  } catch (error) {
    console.error("Mark notifications unread error:", error);
    res.status(500).json({ success: false, message: "Unable to mark notifications as unread." });
  }
};

module.exports = {
  getHodNotifications,
  getAdminNotifications,
  getEmployeeNotifications,
  markNotificationsRead,
  markNotificationsUnread,
};
