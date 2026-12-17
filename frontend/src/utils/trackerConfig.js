export const trackerConfigs = {
  problems: {
    title: 'DSA Tracker',
    description: 'Keep your problem-solving practice organized and review progress by topic.',
    addLabel: 'Add problem',
    emptyTitle: 'No problems tracked yet',
    emptyText: 'Add a problem to start building your practice history.',
    searchPlaceholder: 'Search name, topic or platform',
    searchable: ['name', 'topic', 'platform', 'notes'],
    filters: [
      { key: 'topic', label: 'All topics' },
      { key: 'difficulty', label: 'All difficulty' },
      { key: 'status', label: 'All statuses' },
    ],
    sortOptions: [
      { value: 'date', label: 'Practice date' },
      { value: 'topic', label: 'Topic' },
      { value: 'difficulty', label: 'Difficulty' },
      { value: 'status', label: 'Status' },
      { value: 'name', label: 'Problem name' },
    ],
    fields: [
      { name: 'name', label: 'Problem name', required: true },
      { name: 'topic', label: 'Topic', required: true },
      { name: 'difficulty', label: 'Difficulty', type: 'select', options: ['Easy', 'Medium', 'Hard'], required: true },
      { name: 'platform', label: 'Platform', required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['Solved', 'Attempted', 'Pending'], required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'url', label: 'Problem URL', type: 'url' },
      { name: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
    columns: [
      { key: 'name', label: 'Problem', type: 'link' },
      { key: 'topic', label: 'Topic' },
      { key: 'difficulty', label: 'Difficulty', type: 'badge' },
      { key: 'platform', label: 'Platform' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'date', label: 'Date', type: 'date' },
    ],
    stat: { key: 'status', values: ['Solved', 'Attempted', 'Pending'] },
  },
  goals: {
    title: 'Daily Goals',
    description: 'Set focused tasks and build a consistent preparation routine.',
    addLabel: 'Add goal',
    emptyTitle: 'No goals for this day',
    emptyText: 'Add a task to plan your next preparation session.',
    searchPlaceholder: 'Search task or category',
    searchable: ['title', 'category', 'description'],
    filters: [
      { key: 'category', label: 'All categories' },
      { key: 'priority', label: 'All priorities' },
      { key: 'completed', label: 'All goal states', options: [{ value: 'true', label: 'Complete' }, { value: 'false', label: 'Pending' }] },
    ],
    sortOptions: [
      { value: 'date', label: 'Goal date' },
      { value: 'priority', label: 'Priority' },
      { value: 'completed', label: 'Completion' },
      { value: 'category', label: 'Category' },
      { value: 'title', label: 'Task title' },
    ],
    fields: [
      { name: 'title', label: 'Task title', required: true },
      { name: 'category', label: 'Category', type: 'select', options: ['DSA', 'Projects', 'Applications', 'Learning', 'Other'], required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'], defaultValue: 'Medium', required: true },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
    ],
    columns: [
      { key: 'title', label: 'Task' },
      { key: 'category', label: 'Category', type: 'badge' },
      { key: 'priority', label: 'Priority', type: 'badge' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'completed', label: 'Progress', type: 'toggle' },
    ],
  },
  projects: {
    title: 'Project Tracker',
    description: 'Keep project ideas, active builds, and completed work in one view.',
    addLabel: 'Add project',
    emptyTitle: 'No projects tracked yet',
    emptyText: 'Add a project to keep its progress and links close at hand.',
    searchPlaceholder: 'Search project or tech stack',
    searchable: ['name', 'description', 'techStack'],
    filters: [{ key: 'status', label: 'All statuses' }],
    sortOptions: [
      { value: 'status', label: 'Status' },
      { value: 'progress', label: 'Progress' },
      { value: 'name', label: 'Project name' },
    ],
    fields: [
      { name: 'name', label: 'Project name', required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['Planning', 'In Progress', 'Completed'], required: true },
      { name: 'description', label: 'Description', type: 'textarea', wide: true },
      { name: 'techStack', label: 'Tech stack', placeholder: 'React, Node.js' },
      { name: 'progress', label: 'Progress (%)', type: 'number', min: 0, max: 100, required: true },
      { name: 'githubUrl', label: 'GitHub URL', type: 'url' },
      { name: 'deploymentUrl', label: 'Deployment URL', type: 'url' },
    ],
    columns: [
      { key: 'name', label: 'Project' },
      { key: 'techStack', label: 'Tech stack' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'progress', label: 'Progress', type: 'progress' },
    ],
  },
  internships: {
    title: 'Internship Tracker',
    description: 'Track opportunities and keep next steps visible through every stage.',
    addLabel: 'Add application',
    emptyTitle: 'No applications tracked yet',
    emptyText: 'Add an opportunity to start organizing your application pipeline.',
    searchPlaceholder: 'Search company, role or notes',
    searchable: ['company', 'role', 'notes'],
    filters: [
      { key: 'status', label: 'All statuses' },
      { key: 'company', label: 'All companies' },
      { key: 'role', label: 'All roles' },
    ],
    sortOptions: [
      { value: 'followUpDate', label: 'Follow-up date' },
      { value: 'applicationDate', label: 'Application date' },
      { value: 'status', label: 'Status' },
      { value: 'company', label: 'Company' },
      { value: 'role', label: 'Role' },
    ],
    fields: [
      { name: 'company', label: 'Company', required: true },
      { name: 'role', label: 'Role', required: true },
      { name: 'applicationDate', label: 'Application date', type: 'date', required: true },
      { name: 'followUpDate', label: 'Follow-up date', type: 'date' },
      { name: 'status', label: 'Status', type: 'select', options: ['Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected'], required: true },
      { name: 'applicationUrl', label: 'Application URL', type: 'url' },
      { name: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
    columns: [
      { key: 'company', label: 'Company' },
      { key: 'role', label: 'Role' },
      { key: 'applicationDate', label: 'Applied', type: 'date' },
      { key: 'status', label: 'Status', type: 'badge' },
      { key: 'followUpDate', label: 'Follow-up', type: 'followUp' },
    ],
    stat: {
      values: [
        { key: 'total', label: 'Total applications' },
        { key: 'Interview', label: 'Interviews' },
        { key: 'Selected', label: 'Selections' },
        { key: 'Rejected', label: 'Rejections' },
      ],
    },
  },
};

export function getGoalsTrackerConfig(priorityAvailable, prioritySortingAvailable = priorityAvailable) {
  const config = trackerConfigs.goals;
  if (priorityAvailable && prioritySortingAvailable) return config;
  return {
    ...config,
    description: 'Set focused tasks and build a consistent preparation routine. Priority controls are shown only when the database confirms they are available.',
    filters: priorityAvailable ? config.filters : config.filters.filter((filter) => filter.key !== 'priority'),
    sortOptions: prioritySortingAvailable ? config.sortOptions : config.sortOptions.filter((option) => option.value !== 'priority'),
    fields: priorityAvailable ? config.fields : config.fields.filter((field) => field.name !== 'priority'),
    columns: priorityAvailable ? config.columns : config.columns.filter((column) => column.key !== 'priority'),
  };
}

export function getInternshipTrackerConfig(extendedFieldsAvailable) {
  const config = trackerConfigs.internships;
  if (!extendedFieldsAvailable) return config;

  const statuses = ['Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected', 'Withdrawn'];
  return {
    ...config,
    description: 'Track opportunities, role details, application status, and next steps in one place.',
    searchPlaceholder: 'Search company, role, location or job description',
    searchable: ['company', 'role', 'location', 'jobDescription', 'notes'],
    filters: [
      { key: 'status', label: 'All statuses', options: statuses.map((value) => ({ value, label: value })) },
      { key: 'company', label: 'All companies' },
      { key: 'role', label: 'All roles' },
      { key: 'location', label: 'All locations' },
      { key: 'workMode', label: 'All work modes', options: ['Remote', 'On-site', 'Hybrid'].map((value) => ({ value, label: value })) },
    ],
    sortOptions: [
      { value: 'followUpDate', label: 'Follow-up date' },
      { value: 'applicationDate', label: 'Application date' },
      { value: 'status', label: 'Status' },
      { value: 'company', label: 'Company' },
      { value: 'role', label: 'Role' },
      { value: 'location', label: 'Location' },
      { value: 'workMode', label: 'Work mode' },
      { value: 'stipendAmount', label: 'Stipend' },
    ],
    fields: [
      ...config.fields.filter((field) => field.name !== 'status' && field.name !== 'notes'),
      { name: 'status', label: 'Status', type: 'select', options: statuses, required: true },
      { name: 'location', label: 'Location' },
      { name: 'workMode', label: 'Work mode', type: 'select', options: ['Remote', 'On-site', 'Hybrid'] },
      { name: 'stipendAmount', label: 'Stipend amount', type: 'number', min: 0, max: 9999999999.99, step: 0.01, placeholder: 'Optional' },
      { name: 'stipendCurrency', label: 'Currency code', type: 'text', maxLength: 3, placeholder: 'USD' },
      { name: 'jobDescription', label: 'Job description', type: 'textarea', wide: true },
      { name: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
    columns: [
      ...config.columns.slice(0, 3),
      { key: 'location', label: 'Location' },
      { key: 'workMode', label: 'Work mode', type: 'badge' },
      { key: 'stipendAmount', label: 'Stipend', type: 'stipend' },
      { key: 'jobDescription', label: 'Job description', type: 'description' },
      ...config.columns.slice(3),
    ],
    stat: {
      ...config.stat,
      values: [...config.stat.values, { key: 'Withdrawn', label: 'Withdrawn' }],
    },
  };
}