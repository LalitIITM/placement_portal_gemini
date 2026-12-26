import type {
  ActivityCatalogItem,
  BankQuestionItem,
  ExaminerEvaluationRecord,
  InterviewScheduleRecord,
  JobDriveItem,
  OfferLetterRecord,
  TrainingStageScore,
  TrainingTrack,
} from "../types/portal.js";

export const ACTIVITY_CATALOG: ActivityCatalogItem[] = [
  // Table 1: Common Mandatory (Total 15 pts, Min 10 pts)
  {
    id: "T1-DBMS-1",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "DBMS",
    title: "SQL Basic Certification (HackerRank)",
    description: "SQL Basic Certification Skills on HackerRank",
    points: 1,
    platformHint: "https://www.hackerrank.com/skills-verification",
  },
  {
    id: "T1-DBMS-2",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "DBMS",
    title: "SQL Intermediate Certification (HackerRank)",
    description: "SQL Intermediate Certification Skills on HackerRank",
    points: 1,
    platformHint: "https://www.hackerrank.com/skills-verification",
  },
  {
    id: "T1-DBMS-3",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "DBMS",
    title: "SQL Advanced Certification (HackerRank)",
    description: "SQL Advanced Certification Skills on HackerRank",
    points: 2,
    platformHint: "https://www.hackerrank.com/skills-verification",
  },
  {
    id: "T1-PDSA-1",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "PDSA (Python)",
    title: "PDSA Tasks Easy (20 LeetCode)",
    description: "Solve 20 Easy Level Questions on LeetCode",
    points: 1,
    platformHint: "https://leetcode.com/u/...",
  },
  {
    id: "T1-PDSA-2",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "PDSA (Python)",
    title: "PDSA Tasks Medium (25 LeetCode)",
    description: "Solve 25 Intermediate Level Questions on LeetCode",
    points: 2,
    platformHint: "https://leetcode.com/u/...",
  },
  {
    id: "T1-PDSA-3",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "PDSA (Python)",
    title: "PDSA Tasks Hard (10 LeetCode)",
    description: "Solve 10 Advanced Level Questions on LeetCode",
    points: 4,
    platformHint: "https://leetcode.com/u/...",
  },
  {
    id: "T1-SYS-1",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "System Commands",
    title: "VM Task — Solve VMT1.x Series",
    description:
      "Complete VMT1.x series & HackerRank Linux Shell challenges (grep, sed, awk)",
    points: 3,
    platformHint: "https://www.hackerrank.com/domains/shell",
  },
  {
    id: "T1-CLD-1",
    table: "TABLE_1",
    domain: "COMMON",
    topic: "Cloud & DevOps",
    title: "Introduction to Cloud Computing / AWS Cloud Foundation",
    description:
      "Simplilearn Intro to Cloud Computing or AWS Certified Cloud Practitioner",
    points: 3,
    platformHint: "https://www.simplilearn.com/...",
  },

  // Table 2.1: Internship Mandatory — Software Development (Total 25 pts, Min 15 pts)
  {
    id: "T21-JAVA-1",
    table: "TABLE_2",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Java",
    title: "Java Tasks Easy (HackerRank)",
    description: "Practice Java Easy Tasks on HackerRank",
    points: 1,
    platformHint: "https://www.hackerrank.com/domains/java",
  },
  {
    id: "T21-JAVA-2",
    table: "TABLE_2",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Java",
    title: "Java Tasks Medium (5 Badges)",
    description: "Earn 5 Badges from Java Tasks on HackerRank",
    points: 4,
    platformHint: "https://www.hackerrank.com/domains/java",
  },
  {
    id: "T21-MAD-1",
    table: "TABLE_2",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Modern App Dev",
    title: "Build 4 GitHub Projects (Flask, Vue3)",
    description:
      "Build 4 projects in GitHub using Flask, Vue3 & code contributions",
    points: 5,
    platformHint: "https://github.com/...",
  },
  {
    id: "T21-LNX-1",
    table: "TABLE_2",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Linux Club",
    title: "Linux Club Mandatory Activity",
    description: "Complete mandatory IIC Linux Club practical task",
    points: 10,
    platformHint: "IIC Linux Club Submission Link",
  },
  {
    id: "T21-SWE-1",
    table: "TABLE_2",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Certification",
    title: "Software Engineer Intern Certificate (HackerRank)",
    description: "HackerRank Software Engineer Intern Role Certification",
    points: 5,
    platformHint: "https://www.hackerrank.com/skills-verification",
  },

  // Table 2.2: Internship Mandatory — Data Science (Total 25 pts, Min 15 pts)
  {
    id: "T22-KAG-1",
    table: "TABLE_2",
    domain: "DATA_SCIENCE",
    topic: "ML Practice (Kaggle)",
    title: "Kaggle Regression Competition (RMSE <= 0.50)",
    description:
      "Compete in Regression-based Kaggle Competition and achieve RMSE <= 0.50",
    points: 5,
    platformHint: "https://www.kaggle.com/...",
  },
  {
    id: "T22-KAG-2",
    table: "TABLE_2",
    domain: "DATA_SCIENCE",
    topic: "ML Practice (Kaggle)",
    title: "Kaggle Classification Competition (Accuracy >= 80%)",
    description:
      "Compete in Classification-based Kaggle Competition and achieve Accuracy >= 80%",
    points: 5,
    platformHint: "https://www.kaggle.com/...",
  },
  {
    id: "T22-MLC-1",
    table: "TABLE_2",
    domain: "DATA_SCIENCE",
    topic: "ML Certification",
    title: "Machine Learning Basics Certification",
    description: "Complete verified Machine Learning Basics Certification",
    points: 15,
    platformHint: "Certificate URL",
  },

  // Table 3.1: Full-Time Placement Mandatory — Software Development (Total 40 pts, Min 25 pts)
  {
    id: "T31-SYS-1",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "System Commands",
    title: "VM Tasks — Solve VMT2.x Series",
    description: "Complete advanced VMT2.x series virtual machine tasks",
    points: 5,
    platformHint: "VM Submission Proof",
  },
  {
    id: "T31-EXR-1",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Bash (Exercism)",
    title: "Bash Track on Exercism (30 Problems)",
    description: "Solve 30 problems in the Bash track on Exercism",
    points: 2,
    platformHint: "https://exercism.org/profiles/...",
  },
  {
    id: "T31-EXR-2",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Bash (Exercism)",
    title: "Exercism Reputation > 100 Points",
    description: "Achieve over 100 reputation points on Exercism",
    points: 3,
    platformHint: "https://exercism.org/profiles/...",
  },
  {
    id: "T31-CLD-1",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Cloud Associate",
    title: "Associate Cloud Certification (AWS / Azure AZ-204 / GCP)",
    description:
      "AWS Associate, Microsoft Azure AZ-204, or Google Associate Certification",
    points: 5,
    platformHint: "Credly / Certificate URL",
  },
  {
    id: "T31-APP-1",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "App Dev & GenAI",
    title: "4 Open-Source / FastAPI / React / RAG Chatbot GitHub Projects",
    description:
      "Open-source contributions + 4 GitHub projects using FastAPI, NodeJS/React, GenAI & RAG",
    points: 5,
    platformHint: "https://github.com/...",
  },
  {
    id: "T31-WEB-1",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Web Dev Club",
    title: "Web Development Club Mandatory Activity",
    description: "Complete mandatory IIC Web Development Club activity",
    points: 10,
    platformHint: "IIC Web Dev Club Link",
  },
  {
    id: "T31-SWE-1",
    table: "TABLE_3",
    domain: "SOFTWARE_DEVELOPMENT",
    topic: "Certification",
    title: "Software Engineer Certificate (HackerRank)",
    description: "HackerRank Software Engineer Role Certification",
    points: 10,
    platformHint: "https://www.hackerrank.com/skills-verification",
  },

  // Table 3.2: Full-Time Placement Mandatory — Data Science (Total 40 pts, Min 25 pts)
  {
    id: "T32-VIZ-1",
    table: "TABLE_3",
    domain: "DATA_SCIENCE",
    topic: "Data Visualization",
    title: "Power BI / Tableau / Python Data Analysis Certification",
    description:
      "Microsoft Power BI Data Analyst, Tableau, or Data Analysis with Python Certification",
    points: 5,
    platformHint: "Certificate URL",
  },
  {
    id: "T32-AIML-1",
    table: "TABLE_3",
    domain: "DATA_SCIENCE",
    topic: "AI & ML Club",
    title: "AI & ML Club Mandatory Activity",
    description: "Complete mandatory IIC AI & ML Club project/activity",
    points: 10,
    platformHint: "IIC AI & ML Club Link",
  },
  {
    id: "T32-DLP-1",
    table: "TABLE_3",
    domain: "DATA_SCIENCE",
    topic: "Deep Learning (DLP)",
    title: "DLP — NPPE 1 Score",
    description:
      "Complete and qualify in NPPE1 of Deep Learning Practice (DLP)",
    points: 5,
    platformHint: "IITM BS DLP Scorecard",
  },
  {
    id: "T32-DLP-2",
    table: "TABLE_3",
    domain: "DATA_SCIENCE",
    topic: "Deep Learning (DLP)",
    title: "DLP — NPPE 2 Score",
    description:
      "Complete and qualify in NPPE2 of Deep Learning Practice (DLP)",
    points: 5,
    platformHint: "IITM BS DLP Scorecard",
  },
  {
    id: "T32-DLP-3",
    table: "TABLE_3",
    domain: "DATA_SCIENCE",
    topic: "Deep Learning (DLP)",
    title: "DLP — NPPE 3 Score",
    description:
      "Complete and qualify in NPPE3 of Deep Learning Practice (DLP)",
    points: 5,
    platformHint: "IITM BS DLP Scorecard",
  },
  {
    id: "T32-AWS-1",
    table: "TABLE_3",
    domain: "DATA_SCIENCE",
    topic: "AWS / GenAI Cert",
    title: "AWS Academy Data Engineering / ML / NLP / GenAI Foundations",
    description:
      "Complete AWS Academy Data Engineering, ML Foundations, NLP, or GenAI Foundations",
    points: 10,
    platformHint: "AWS Credly / Certificate URL",
  },
];

// Blank template: used when a student has no saved marks, so it must never hold scores.
export const INITIAL_TRAINING_STAGES: TrainingStageScore[] = [
  // Level 1: Soft Skills Training (Overall Cutoff 80%, Stage Cutoff 70%, Max 2 Attempts/Stage)
  {
    id: "L1-S1",
    level: 1,
    stageNum: 1,
    title: "Placement Prep",
    description: "Video-based communication training",
    evaluationType: "MARKS",
    maxMarks: 20,
    minRequired: 14,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L1-S2",
    level: 1,
    stageNum: 2,
    title: "Listening Comprehension I",
    description: "Listen to audio and write a paragraph response via LMS",
    evaluationType: "MARKS",
    maxMarks: 20,
    minRequired: 14,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L1-S3",
    level: 1,
    stageNum: 3,
    title: "Listening Comprehension II",
    description: "Listen and speak to answer given questions",
    evaluationType: "MARKS",
    maxMarks: 20,
    minRequired: 14,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L1-S4",
    level: 1,
    stageNum: 4,
    title: "Self-Introduction Video",
    description: "Formally dressed video recording",
    evaluationType: "MARKS",
    maxMarks: 40,
    minRequired: 28,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L1-S5",
    level: 1,
    stageNum: 5,
    title: "Email Writing",
    description: "Write formal/professional corporate emails",
    evaluationType: "MARKS",
    maxMarks: 20,
    minRequired: 14,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },

  // Level 2: Focus Finder (Overall Cutoff 60%, Stage Cutoff 70%, Max 2 Attempts/Stage)
  {
    id: "L2-S1",
    level: 2,
    stageNum: 1,
    title: "Behavioral Assessment",
    description: "Scenario-based response & live training assessment",
    evaluationType: "MARKS",
    maxMarks: 20,
    minRequired: 14,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L2-S2",
    level: 2,
    stageNum: 2,
    title: "Self-Paced Aptitude Test",
    description: "Analytical, quantitative, and logical tests",
    evaluationType: "MARKS",
    maxMarks: 30,
    minRequired: 21,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L2-S3",
    level: 2,
    stageNum: 3,
    title: "Project Presentation",
    description: "Present a short-term project added in resume",
    evaluationType: "MARKS",
    maxMarks: 30,
    minRequired: 21,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },

  // Level 3: Hire Tracking (Overall Cutoff 60%, Stage Cutoff 60%, Max 2 Attempts/Stage)
  {
    id: "L3-S1",
    level: 3,
    stageNum: 1,
    title: "Technical Comprehensive Test",
    description: "Test on syllabus and industry-based concepts",
    evaluationType: "MARKS",
    maxMarks: 25,
    minRequired: 15,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L3-S2",
    level: 3,
    stageNum: 2,
    title: "Technical AI Mock Interview",
    description: "Realistic, AI-evaluated interview simulation",
    evaluationType: "AI_MOCK",
    maxMarks: 0,
    minRequired: 0,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
  {
    id: "L3-S3",
    level: 3,
    stageNum: 3,
    title: "1-on-1 Session with Examiner",
    description: "Domain fundamentals, resume deep-dive & placement readiness",
    evaluationType: "ONE_ON_ONE",
    maxMarks: 0,
    minRequired: 0,
    obtainedMarks: 0,
    attemptsUsed: 0,
    maxAttempts: 2,
    statusText: "PENDING",
  },
];

export const INITIAL_INTERVIEWS: InterviewScheduleRecord[] = [];

export const INITIAL_OFFERS: OfferLetterRecord[] = [];

export const QUIZ_DURATION_SECONDS = 30 * 60;
export const QUESTIONS_PER_QUIZ = 15;

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Bihar",
  "Delhi",
  "Gujarat",
  "Haryana",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Other",
];

// 1. Data Science — Internship Track Question Bank (24 unique questions)
const SEED_DS_INTERNSHIP_BANK: Array<[string, string[], number]> = [
  [
    "When should StandardScaler be fit inside a cross-validation pipeline?",
    [
      "On the entire dataset before splitting",
      "Inside each training fold only, then applied to validation",
      "Only on the test set",
      "After hyperparameter tuning",
    ],
    1,
  ],
  [
    "Which metric is most informative on a heavily imbalanced 1% positive class dataset?",
    [
      "Raw Accuracy",
      "PR-AUC (Precision-Recall AUC)",
      "R-squared",
      "Mean Bias Error",
    ],
    1,
  ],
  [
    "Which SQL window function assigns consecutive ranks without gaps for ties?",
    ["RANK()", "DENSE_RANK()", "ROW_NUMBER()", "NTILE(4)"],
    1,
  ],
  [
    "What does L1 (Lasso) regularization uniquely encourage compared to L2 (Ridge)?",
    [
      "Exact zero feature weights (sparsity)",
      "Uniformly small weights",
      "Faster matrix inversion",
      "Higher variance",
    ],
    0,
  ],
  [
    "Which hypothesis test compares medians across two independent non-normal samples?",
    ["Paired t-test", "Mann-Whitney U test", "Chi-square test", "ANOVA F-test"],
    1,
  ],
  [
    "Why is stratified splitting recommended for classification datasets?",
    [
      "Preserves class proportions across train and test folds",
      "Removes outliers",
      "Normalizes skewed features",
      "Reduces dimensionality",
    ],
    0,
  ],
  [
    "In A/B testing, what does statistical power (1 - β) measure?",
    [
      "Probability of rejecting a false null hypothesis",
      "Type I error probability",
      "Sample mean variance",
      "Confidence interval width",
    ],
    0,
  ],
  [
    "Which distance metric is invariant to vector magnitude and ideal for TF-IDF text embeddings?",
    [
      "Euclidean distance",
      "Cosine similarity/distance",
      "Manhattan distance",
      "Hamming distance",
    ],
    1,
  ],
  [
    "What causes target leakage in time-series forecasting?",
    [
      "Using future lags or post-event aggregates as features",
      "Using rolling historical means",
      "Encoding day-of-week",
      "Dropping missing timestamps",
    ],
    0,
  ],
  [
    "Which loss function is minimized by binary logistic regression?",
    [
      "Hinge loss",
      "Binary cross-entropy (log loss)",
      "Huber loss",
      "Triplet loss",
    ],
    1,
  ],
  [
    "What does PCA maximize along its first principal component?",
    [
      "Class separability",
      "Projected variance of centered data",
      "Mutual information",
      "L1 sparsity",
    ],
    1,
  ],
  [
    "In k-means clustering, what does the silhouette score measure?",
    [
      "Cluster cohesion vs separation",
      "Iteration count",
      "Feature correlation",
      "Outlier count",
    ],
    0,
  ],
  [
    "Which technique addresses class imbalance by interpolating synthetic minority points?",
    ["SMOTE", "Random column shuffling", "Standard scaling", "PCA whitening"],
    0,
  ],
  [
    "Which SQL clause filters groups after aggregation?",
    ["WHERE", "HAVING", "ORDER BY", "DISTINCT"],
    1,
  ],
  [
    "What is the variance inflation factor (VIF) used to diagnose?",
    [
      "Heteroscedasticity",
      "Multicollinearity among predictors",
      "Autocorrelation",
      "Non-normality of target",
    ],
    1,
  ],
  [
    "In gradient boosted trees, what does lowering learning rate with more estimators generally improve?",
    [
      "Generalization performance",
      "Training speed",
      "Memory footprint",
      "Label noise",
    ],
    0,
  ],
  [
    "What is the difference between UNION and UNION ALL in SQL?",
    [
      "UNION deduplicates rows; UNION ALL retains all duplicates",
      "UNION ALL sorts automatically",
      "UNION requires identical column names",
      "UNION only works on indexed tables",
    ],
    0,
  ],
  [
    "Which Pandas operation avoids chained-indexing SettingWithCopyWarning?",
    [
      "Using .loc[row_indexer, col_indexer] in a single step",
      "Chaining df[a][b] = val",
      "Disabling garbage collection",
      "Converting to list first",
    ],
    0,
  ],
  [
    "What does a ROC curve plot across classification thresholds?",
    [
      "True Positive Rate vs False Positive Rate",
      "Precision vs Recall",
      "Loss vs Epoch",
      "Bias vs Variance",
    ],
    0,
  ],
  [
    "When is median imputation preferred over mean imputation?",
    [
      "When the numeric feature has heavy skewness or outliers",
      "When data is categorical",
      "When missingness is 0%",
      "When variance is zero",
    ],
    0,
  ],
  [
    "Which SQL join returns all rows from the left table and matched rows from the right table?",
    ["LEFT OUTER JOIN", "INNER JOIN", "CROSS JOIN", "SELF JOIN"],
    0,
  ],
  [
    "Which diagnostic plot compares empirical sample quantiles against theoretical normal quantiles?",
    ["Q-Q Plot", "ROC Curve", "Scree Plot", "Partial Dependence Plot"],
    0,
  ],
  [
    "Why is Huber loss preferred over MSE when target labels contain severe outliers?",
    [
      "It transitions from quadratic to linear error beyond threshold delta",
      "It ignores all residuals",
      "It forces sparse coefficients",
      "It requires no hyperparameter",
    ],
    0,
  ],
  [
    "What does the F1-score compute?",
    [
      "Harmonic mean of Precision and Recall",
      "Arithmetic mean of Accuracy and Specificity",
      "Area under the Lift curve",
      "Log-odds ratio",
    ],
    0,
  ],
];

// 2. Data Science — Full-Time Placement Question Bank (24 distinct production ML & statistical modeling questions)
const SEED_DS_FULLTIME_BANK: Array<[string, string[], number]> = [
  [
    "What does a high Population Stability Index (PSI > 0.25) indicate in production?",
    [
      "Significant covariate distribution shift",
      "Zero model latency",
      "Perfect calibration",
      "Training-only overfitting",
    ],
    0,
  ],
  [
    "Which technique calibrates predicted probabilities without altering rank ordering?",
    ["Dropout", "Isotonic / Platt Calibration", "L1 Pruning", "PCA"],
    1,
  ],
  [
    "What is the primary purpose of an out-of-time (OOT) validation split?",
    [
      "Verify temporal stability against concept drift",
      "Speed up grid search",
      "Tune batch size",
      "Replace unit tests",
    ],
    0,
  ],
  [
    "What does SHAP provide for gradient boosted tree models?",
    [
      "Consistent local feature attribution values",
      "Hyperparameter bounds",
      "Database indexing",
      "GPU profiling",
    ],
    0,
  ],
  [
    "What does the Benjamini-Hochberg procedure control during multiple hypothesis testing?",
    [
      "False Discovery Rate (FDR)",
      "Model variance",
      "Learning rate decay",
      "Gradient clipping threshold",
    ],
    0,
  ],
  [
    "In survival analysis, what does right-censoring mean for an observation?",
    [
      "The event has not occurred yet by the end of the study window",
      "The feature values were deleted",
      "The label was inverted",
      "The sample failed quality checks",
    ],
    0,
  ],
  [
    "What is the primary role of an embedding layer in deep learning for high-cardinality categoricals?",
    [
      "Maps discrete IDs into dense low-dimensional continuous vectors",
      "Performs one-hot expansion on disk",
      "Normalizes batch gradients",
      "Prunes dead ReLU neurons",
    ],
    0,
  ],
  [
    "In Bayesian inference, what is a conjugate prior?",
    [
      "A prior distribution yielding a posterior in the same probability family",
      "A uniform uninformative prior only",
      "A point-mass Dirac prior",
      "A cross-validated hyperparameter",
    ],
    0,
  ],
  [
    "What does Kullback-Leibler (KL) divergence measure between distributions P and Q?",
    [
      "Relative entropy (information lost when Q approximates P)",
      "Euclidean distance between means",
      "Pearson correlation",
      "Sample size ratio",
    ],
    0,
  ],
  [
    "Why do online feature stores maintain separate offline and online storage tiers?",
    [
      "Sub-10ms point lookups for serving vs high-throughput batch scans for training",
      "Offline stores cannot store floats",
      "Online stores forbid primary keys",
      "To duplicate raw CSV files",
    ],
    0,
  ],
  [
    "In causal inference, what does the Difference-in-Differences (DiD) estimator assume?",
    [
      "Parallel trends between treatment and control groups absent intervention",
      "Random assignment at the individual level",
      "Zero confounding covariates",
      "Linearity of propensity scores",
    ],
    0,
  ],
  [
    "How does CUPED reduce variance in online A/B experiments?",
    [
      "Adjusts post-experiment metrics using correlated pre-experiment covariates",
      "Increases sample size by bootstrapping",
      "Drops the top 10% of users",
      "Uses one-tailed t-tests",
    ],
    0,
  ],
  [
    "What problem does Approximate Nearest Neighbor (HNSW / IVF) solve in vector retrieval?",
    [
      "Sub-linear similarity search over millions of dense embeddings",
      "Exact SQL joins on JSONB",
      "Gradient checkpointing",
      "Lossless image compression",
    ],
    0,
  ],
  [
    "In LightGBM, why does Gradient-based One-Side Sampling (GOSS) speed up training?",
    [
      "Retains instances with large gradients while randomly sampling small-gradient instances",
      "Drops all categorical features",
      "Uses full-batch second-order Hessians only",
      "Disables tree pruning",
    ],
    0,
  ],
  [
    "What does the Brier score evaluate for probabilistic classifiers?",
    [
      "Mean squared error between predicted probabilities and binary outcomes",
      "Ranking AUC across imbalanced classes",
      "Feature collinearity",
      "Cluster purity",
    ],
    0,
  ],
  [
    "Why is GroupKFold required when a dataset contains multiple rows per user or session?",
    [
      "Prevents entity leakage across train and validation splits",
      "Balances class weights automatically",
      "Speeds up matrix multiplication",
      "Normalizes target skewness",
    ],
    0,
  ],
  [
    "In multi-armed bandits, how does Thompson Sampling balance exploration and exploitation?",
    [
      "Samples parameters from each arm's posterior reward distribution and picks the highest",
      "Always picks the arm with highest empirical mean",
      "Selects arms uniformly at random forever",
      "Uses fixed round-robin scheduling",
    ],
    0,
  ],
  [
    "What causes catastrophic forgetting during continual fine-tuning of neural networks?",
    [
      "Gradient updates overwrite weights critical to earlier tasks",
      "Learning rate equals zero",
      "Batch normalization is frozen",
      "Weight decay is disabled",
    ],
    0,
  ],
  [
    "In recommendation systems, what is the cold-start problem?",
    [
      "Lack of historical interaction data for new users or items",
      "GPU thermal throttling during inference",
      "Over-regularization of matrix factorization",
      "Duplicate item IDs in catalog",
    ],
    0,
  ],
  [
    "Why apply log1p transformation to heavy-tailed monetary or count targets?",
    [
      "Stabilizes variance and reduces right-skew influence on residuals",
      "Converts regression to classification",
      "Removes all zero values",
      "Guarantees normal residuals",
    ],
    0,
  ],
  [
    "What does the Kolmogorov-Smirnov (KS) two-sample statistic measure in drift monitoring?",
    [
      "Maximum vertical distance between two empirical CDFs",
      "Ratio of sample variances",
      "Correlation of residuals",
      "Number of missing values",
    ],
    0,
  ],
  [
    "In shadow deployment of a new ML model, how is live traffic handled?",
    [
      "Production traffic is mirrored to the candidate model without affecting user responses",
      "50% of users receive candidate predictions immediately",
      "Offline batch files are replayed once a month",
      "The primary model is shut down during evaluation",
    ],
    0,
  ],
  [
    "What is focal loss designed to address in dense object detection or extreme class imbalance?",
    [
      "Down-weights well-classified easy negatives so training focuses on hard examples",
      "Eliminates bounding-box regression",
      "Replaces non-maximum suppression",
      "Enforces L1 weight sparsity",
    ],
    0,
  ],
  [
    "Why are monotonic constraints often enforced on credit-risk or pricing GBMs?",
    [
      "Ensures domain-consistent directional behavior and regulatory interpretability",
      "Reduces tree depth to 1",
      "Eliminates validation splits",
      "Forces linear decision boundaries",
    ],
    0,
  ],
];

// 3. Software Development — Internship Track Question Bank (24 unique questions)
const SEED_SD_INTERNSHIP_BANK: Array<[string, string[], number]> = [
  [
    "Which HTTP status code best represents a business-rule conflict like exceeding max attempts?",
    ["200 OK", "302 Found", "409 Conflict", "502 Bad Gateway"],
    2,
  ],
  [
    "What is the average lookup time complexity in a balanced binary search tree?",
    ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
    1,
  ],
  [
    "Which Git command replays commits from a feature branch onto the tip of main cleanly?",
    ["git rebase main", "git stash pop", "git bisect", "git tag"],
    0,
  ],
  [
    "What does CORS preflight (OPTIONS) verify before a browser sends a cross-origin POST?",
    [
      "Allowed origins, HTTP methods, and custom headers",
      "TLS certificate chain",
      "DB connection pool",
      "DNSSEC records",
    ],
    0,
  ],
  [
    "Which data structure underlies Dijkstra's shortest-path algorithm for O((V+E) log V) runtime?",
    [
      "Min-Priority Queue (Binary Heap)",
      "LIFO Stack",
      "Circular Buffer",
      "Disjoint Set",
    ],
    0,
  ],
  [
    "Why parameterize SQL queries instead of string concatenation?",
    [
      "Prevents SQL injection and enables query plan reuse",
      "Bypasses transactions",
      "Disables foreign keys",
      "Compresses text columns",
    ],
    0,
  ],
  [
    "In React, what causes an infinite re-render loop inside useEffect?",
    [
      "Updating state unconditionally without a proper dependency array",
      "Using TypeScript interfaces",
      "Memoizing callbacks",
      "Rendering lists with keys",
    ],
    0,
  ],
  [
    "Which HTTP status code indicates the client has sent too many requests in a given timeframe?",
    [
      "429 Too Many Requests",
      "401 Unauthorized",
      "403 Forbidden",
      "422 Unprocessable Entity",
    ],
    0,
  ],
  [
    "What is the worst-case time complexity of quicksort without randomized pivot selection?",
    ["O(n^2)", "O(n log n)", "O(log n)", "O(1)"],
    0,
  ],
  [
    "Which React hook preserves a mutable value across renders without triggering re-renders?",
    ["useRef", "useState", "useEffect", "useReducer"],
    0,
  ],
  [
    "What is the key difference between HTTP 401 Unauthorized and 403 Forbidden?",
    [
      "401 means unauthenticated; 403 means authenticated but lacking permission",
      "401 is for POST only; 403 is for GET",
      "403 triggers automatic token refresh",
      "They are identical in RFC 9110",
    ],
    0,
  ],
  [
    "Which data structure provides O(1) amortized push/pop at both ends?",
    [
      "Deque (Double-Ended Queue)",
      "Singly Linked List",
      "Binary Max-Heap",
      "Trie",
    ],
    0,
  ],
  [
    "Why should stable unique keys (not array index) be used when rendering dynamic lists in React?",
    [
      "Prevents state mismatch and unnecessary DOM re-creation on reorder/delete",
      "Enables CSS Grid",
      "Avoids TypeScript errors",
      "Compresses JSX bundles",
    ],
    0,
  ],
  [
    "What does a foreign key constraint enforce in a relational database?",
    [
      "Referential integrity between child and parent table rows",
      "Automatic full-text indexing",
      "Row-level encryption",
      "Read-only table access",
    ],
    0,
  ],
  [
    "Which HTTP method is defined as both safe and idempotent?",
    ["GET", "POST", "PATCH", "CONNECT"],
    0,
  ],
  [
    "What is the time complexity of finding connected components in an undirected graph using BFS/DFS?",
    ["O(V + E)", "O(V^2 log V)", "O(E log V)", "O(V!)"],
    0,
  ],
  [
    "In REST APIs, when is 201 Created the standard response status?",
    [
      "When a POST request successfully creates a new resource",
      "When a GET returns an empty list",
      "When validation fails",
      "When a record is deleted",
    ],
    0,
  ],
  [
    "What does git bisect use to locate the commit that introduced a regression?",
    [
      "Binary search across commit history",
      "Three-way merge conflict resolution",
      "Interactive rebase squashing",
      "Reflog garbage collection",
    ],
    0,
  ],
  [
    "In TypeScript, what is the difference between unknown and any?",
    [
      "unknown requires type narrowing before operations; any disables type checking",
      "any is stricter than unknown",
      "unknown only works for primitives",
      "They compile to different JS syntax",
    ],
    0,
  ],
  [
    "What does a B-Tree index accelerate in SQL queries?",
    [
      "Equality (=) and range (<, >, BETWEEN) predicates on indexed columns",
      "Full-table sequential scans only",
      "Unindexed LIKE '%substring%' searches",
      "Network serialization",
    ],
    0,
  ],
  [
    "Why store password hashes using bcrypt or Argon2 instead of plain SHA-256?",
    [
      "Adaptive work factor and built-in salting resist GPU brute-force attacks",
      "SHA-256 produces longer strings",
      "bcrypt is reversible for password recovery",
      "Argon2 requires no CPU",
    ],
    0,
  ],
  [
    "What is a hash collision in a hash table?",
    [
      "Two distinct keys map to the same bucket index",
      "The hash table runs out of RAM",
      "A key is null",
      "The load factor reaches zero",
    ],
    0,
  ],
  [
    "In CSS Flexbox, what does justify-content control?",
    [
      "Alignment along the main axis",
      "Alignment along the cross axis",
      "Grid template columns",
      "Z-index stacking context",
    ],
    0,
  ],
  [
    "What is the purpose of an environment file (.env) excluded via .gitignore?",
    [
      "Keeps secrets and environment-specific config out of source control",
      "Speeds up Vite bundling",
      "Stores database migrations",
      "Defines Docker base images",
    ],
    0,
  ],
];

// 4. Software Development — Full-Time Placement Question Bank (24 distinct backend, DB & distributed systems questions)
const SEED_SD_FULLTIME_BANK: Array<[string, string[], number]> = [
  [
    "Why should blocking I/O calls be avoided inside an async FastAPI route?",
    [
      "They stall the single-threaded asyncio event loop",
      "FastAPI rejects sync functions",
      "PostgreSQL drops sync connections",
      "CORS headers fail",
    ],
    0,
  ],
  [
    "How is immutability guaranteed on an enterprise audit log table?",
    [
      "Soft-delete flags",
      "Blocking UPDATE/DELETE at ORM hooks and DB triggers",
      "Nightly truncation",
      "Client-side caching",
    ],
    1,
  ],
  [
    "What is the primary advantage of keyset pagination over large OFFSET queries?",
    [
      "Eliminates indexes",
      "O(log N) index seek without scanning skipped rows",
      "Automatic compression",
      "Disables isolation",
    ],
    1,
  ],
  [
    "What does an idempotency key prevent on POST application or payment endpoints?",
    [
      "Duplicate side effects on network retries",
      "SQL injection",
      "Slow DNS lookups",
      "JWT expiration",
    ],
    0,
  ],
  [
    "Which PostgreSQL index type is best suited for JSONB containment (@>) queries?",
    ["B-Tree", "GIN (Generalized Inverted Index)", "Hash", "BRIN"],
    1,
  ],
  [
    "In JWT authentication, why use short-lived access tokens paired with refresh tokens?",
    [
      "Limits exposure window if an access token is compromised",
      "Eliminates HTTPS",
      "Avoids signature verification",
      "Stores passwords in plaintext",
    ],
    0,
  ],
  [
    "Which PostgreSQL isolation level prevents dirty reads and non-repeatable reads?",
    ["READ UNCOMMITTED", "REPEATABLE READ", "READ COMMITTED", "NONE"],
    1,
  ],
  [
    "What problem does a circuit breaker pattern solve in distributed services?",
    [
      "Cascading failures when a downstream dependency degrades",
      "Schema migrations",
      "Static asset bundling",
      "CSS layout shifts",
    ],
    0,
  ],
  [
    "What is the purpose of a database connection pooler like PgBouncer?",
    [
      "Multiplexes client connections onto a bounded pool of DB backends",
      "Replaces backups",
      "Encrypts disk volumes",
      "Formats JSON",
    ],
    0,
  ],
  [
    "Which HTTP response header enforces HTTPS-only connections in browsers?",
    [
      "Strict-Transport-Security (HSTS)",
      "X-Powered-By",
      "Accept-Encoding",
      "ETag",
    ],
    0,
  ],
  [
    "Which CAP theorem trade-off does a strongly consistent PostgreSQL primary choose during a partition?",
    [
      "Consistency over Availability (CP)",
      "Availability over Consistency (AP)",
      "Neither",
      "Eventual disk sync",
    ],
    0,
  ],
  [
    "What does EXPLAIN ANALYZE in PostgreSQL show that EXPLAIN alone does not?",
    [
      "Actual execution times and row counts from running the query",
      "Table column types",
      "User permissions",
      "Index definitions",
    ],
    0,
  ],
  [
    "Which rate-limiting algorithm allows short bursts while enforcing a steady average rate?",
    ["Token Bucket", "Bubble Sort", "Round-Robin DNS", "Two-Phase Commit"],
    0,
  ],
  [
    "What does optimistic locking typically use to detect concurrent row updates?",
    [
      "A version number or timestamp checked in the UPDATE WHERE clause",
      "Exclusive table-level locks on read",
      "Disabling WAL logging",
      "Single-threaded web workers",
    ],
    0,
  ],
  [
    "In OAuth 2.0 / OIDC for SPAs, why is PKCE (Proof Key for Code Exchange) mandatory?",
    [
      "Prevents authorization code interception without embedding a client secret",
      "Encrypts localStorage cookies",
      "Replaces TLS certificates",
      "Bypasses token expiry",
    ],
    0,
  ],
  [
    "Why use an Outbox Pattern when publishing domain events alongside PostgreSQL writes?",
    [
      "Guarantees atomic persistence of state and event without dual-write loss",
      "Eliminates message brokers",
      "Compresses JSON payloads",
      "Avoids primary keys",
    ],
    0,
  ],
  [
    "What does a Covering Index (INCLUDE columns) in PostgreSQL enable?",
    [
      "Index-Only Scans without fetching heap table pages",
      "Automatic table partitioning",
      "Full-text stemming",
      "Foreign key cascading",
    ],
    0,
  ],
  [
    "In container security, why run FastAPI/Node workloads as a non-root user?",
    [
      "Limits blast radius if an application vulnerability is exploited",
      "Increases CPU clock speed",
      "Enables privileged port binding",
      "Disables memory limits",
    ],
    0,
  ],
  [
    "What causes write amplification in LSM-tree storage engines (like RocksDB/Cassandra)?",
    [
      "Background SSTable compaction rewriting key-value pairs across levels",
      "B-Tree page splits on reads",
      "Row-level foreign key checks",
      "TLS handshake overhead",
    ],
    0,
  ],
  [
    "Why use SELECT ... FOR UPDATE SKIP LOCKED in a PostgreSQL job queue?",
    [
      "Allows concurrent workers to claim distinct pending jobs without lock contention",
      "Disables ACID durability",
      "Drops dead tuples automatically",
      "Forces sequential table scans",
    ],
    0,
  ],
  [
    "In distributed tracing, what is the purpose of propagating a W3C traceparent header?",
    [
      "Correlates spans across microservices into a single end-to-end request trace",
      "Caches DNS lookups",
      "Compresses HTTP/2 frames",
      "Enforces CORS origin checks",
    ],
    0,
  ],
  [
    "What is a thundering herd (cache stampede) problem and how is it mitigated?",
    [
      "Many requests miss an expired cache key simultaneously; mitigated via request coalescing or jittered TTLs",
      "Database disk reaches 100% IOPS on backups",
      "JWT keys expire every second",
      "DNS TTL is set to 24 hours",
    ],
    0,
  ],
  [
    "Why prefer Zero-Downtime Expand-and-Contract migrations for live PostgreSQL schemas?",
    [
      "Avoids long ACCESS EXCLUSIVE locks and maintains compatibility across rolling deploys",
      "Eliminates foreign keys permanently",
      "Rebuilds all indexes synchronously",
      "Skips staging environments",
    ],
    0,
  ],
  [
    "What does backpressure achieve in streaming or async producer-consumer pipelines?",
    [
      "Signals upstream producers to slow down when downstream consumers saturate",
      "Drops all unacknowledged messages",
      "Doubles thread pool size infinitely",
      "Disables TCP flow control",
    ],
    0,
  ],
];

export function buildInitialQuestionBank(): BankQuestionItem[] {
  const bank: BankQuestionItem[] = [];
  SEED_DS_INTERNSHIP_BANK.forEach(([prompt, options, correctIndex], idx) => {
    bank.push({
      id: `ds-INTERNSHIP-${idx + 1}`,
      domain: "DATA_SCIENCE",
      track: "INTERNSHIP",
      prompt,
      options,
      correctIndex,
    });
  });
  SEED_DS_FULLTIME_BANK.forEach(([prompt, options, correctIndex], idx) => {
    bank.push({
      id: `ds-SOFTWARE_DEVELOPMENT-${idx + 1}`,
      domain: "DATA_SCIENCE",
      track: "SOFTWARE_DEVELOPMENT",
      prompt,
      options,
      correctIndex,
    });
  });
  SEED_SD_INTERNSHIP_BANK.forEach(([prompt, options, correctIndex], idx) => {
    bank.push({
      id: `sd-INTERNSHIP-${idx + 1}`,
      domain: "SOFTWARE_DEVELOPMENT",
      track: "INTERNSHIP",
      prompt,
      options,
      correctIndex,
    });
  });
  SEED_SD_FULLTIME_BANK.forEach(([prompt, options, correctIndex], idx) => {
    bank.push({
      id: `sd-SOFTWARE_DEVELOPMENT-${idx + 1}`,
      domain: "SOFTWARE_DEVELOPMENT",
      track: "SOFTWARE_DEVELOPMENT",
      prompt,
      options,
      correctIndex,
    });
  });
  return bank;
}

export function mergeSeededQuestionBank(
  existing: BankQuestionItem[],
): BankQuestionItem[] {
  const deletedIds = new Set<string>(
    (() => {
      try {
        const raw = localStorage.getItem("iitm_os_deleted_qb_ids_v1");
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    })(),
  );
  const existingIds = new Set(existing.map((q) => q.id));
  const missingSeeds = buildInitialQuestionBank().filter(
    (seed) => !existingIds.has(seed.id) && !deletedIds.has(seed.id),
  );
  return [...existing, ...missingSeeds];
}

export const INITIAL_TRACKS: TrainingTrack[] = [
  {
    id: "track-ds-intern",
    code: "DS-INT-101",
    title: "Data Science — Internship Track",
    domain: "DATA_SCIENCE",
    track: "INTERNSHIP",
    skillTag: "Data Science Internship Ready",
    passThresholdPct: 75,
    attemptsUsed: 0,
    maxAttempts: 3,
    bestScorePct: null,
    modules: [
      {
        id: "m-1",
        title: "SQL Analytics & Window Functions",
        durationMinutes: 25,
        summary: "Cohort queries, DENSE_RANK, and aggregation hygiene.",
        completed: false,
      },
      {
        id: "m-2",
        title: "Leakage-Free Cross-Validation",
        durationMinutes: 30,
        summary: "Fold-safe scalers and stratified splits.",
        completed: false,
      },
    ],
  },
  {
    id: "track-ds-sde",
    code: "DS-SDE-201",
    title: "Data Science — Software Development Track",
    domain: "DATA_SCIENCE",
    track: "SOFTWARE_DEVELOPMENT",
    skillTag: "Production ML & Data Engineering",
    passThresholdPct: 75,
    attemptsUsed: 0,
    maxAttempts: 3,
    bestScorePct: null,
    modules: [
      {
        id: "m-3",
        title: "Model Calibration & Threshold Tuning",
        durationMinutes: 25,
        summary:
          "Platt/Isotonic calibration and cost-sensitive operating points.",
        completed: false,
      },
      {
        id: "m-4",
        title: "Covariate Drift & Telemetry (PSI/KS)",
        durationMinutes: 30,
        summary: "Detect production data drift before accuracy degrades.",
        completed: false,
      },
    ],
  },
  {
    id: "track-sd-intern",
    code: "SD-INT-102",
    title: "Software Development — Internship Track",
    domain: "SOFTWARE_DEVELOPMENT",
    track: "INTERNSHIP",
    skillTag: "Software Dev Internship Ready",
    passThresholdPct: 75,
    attemptsUsed: 0,
    maxAttempts: 3,
    bestScorePct: null,
    modules: [
      {
        id: "m-5",
        title: "Core Data Structures & Graph Algorithms",
        durationMinutes: 25,
        summary: "Heaps, hash tables, BFS/DFS, and shortest paths.",
        completed: false,
      },
      {
        id: "m-6",
        title: "REST Semantics & Relational Indexing",
        durationMinutes: 25,
        summary: "HTTP status codes, keyset pagination, and B-Trees.",
        completed: false,
      },
    ],
  },
  {
    id: "track-sd-sde",
    code: "SD-SDE-202",
    title: "Software Development — Software Development Track",
    domain: "SOFTWARE_DEVELOPMENT",
    track: "SOFTWARE_DEVELOPMENT",
    skillTag: "Full-Stack & Distributed SDE",
    passThresholdPct: 75,
    attemptsUsed: 0,
    maxAttempts: 3,
    bestScorePct: null,
    modules: [
      {
        id: "m-7",
        title: "Async FastAPI & Connection Pooling",
        durationMinutes: 25,
        summary: "Prevent event-loop starvation at 50k concurrent users.",
        completed: false,
      },
      {
        id: "m-8",
        title: "Idempotency, Circuit Breakers & RBAC",
        durationMinutes: 30,
        summary: "Build resilient, tamper-audited backend systems.",
        completed: false,
      },
    ],
  },
];

export const INITIAL_JOBS: JobDriveItem[] = [
  {
    id: "job-flipkart-intern",
    jobCode: "DRV-2026-FLIPKART-INT",
    companyName: "Flipkart",
    title: "Data Science & Analytics Intern (6 Months)",
    roleType: "INTERNSHIP",
    domain: "DATA_SCIENCE",
    location: "Bengaluru",
    compensation: "₹75,000 / month",
    workMode: "HYBRID",
    openingsCount: 6,
    applicationDeadline: "2026-12-10",
    selectionRounds:
      "Resume Shortlist → Online Python/ML Assessment → Technical Interview",
    description:
      "Supply-chain demand forecasting, anomaly detection, and A/B experimentation.",
    jdText:
      "Role Overview:\nJoin Flipkart Supply Chain Analytics as a Data Science & Analytics Intern (6 Months) to build demand forecasting and anomaly detection pipelines.\n\nKey Responsibilities:\n• Build time-series forecasting & inventory optimization models in Python & SQL.\n• Design A/B experimentation metrics for fulfillment centers.\n• Present weekly insights to product and operations leads.\n\nEligibility & Perks:\n• Open to IITM BS Diploma, BSc, and BS students with CGPA >= 7.5.\n• PPO conversion opportunity based on 6-month performance review.",
    minCgpa: 7.5,
    maxBacklogs: 0,
    allowedLevels: ["DIPLOMA", "BSC", "BS"],
    requireExaminerReady: false,
    requiredSkillTags: [],
  },
  {
    id: "job-zoho-intern",
    jobCode: "DRV-2026-ZOHO-INT",
    companyName: "Zoho Corporation",
    title: "Software Developer Intern",
    roleType: "INTERNSHIP",
    domain: "SOFTWARE_DEVELOPMENT",
    location: "Chennai",
    compensation: "₹45,000 / month",
    description:
      "Full-stack cloud productivity applications, REST APIs, and relational query tuning.",
    minCgpa: 7.0,
    maxBacklogs: 1,
    allowedLevels: ["DIPLOMA", "BSC", "BS"],
    requireExaminerReady: false,
    requiredSkillTags: [],
  },
  {
    id: "job-fractal-ft",
    jobCode: "DRV-2026-FRACTAL",
    companyName: "Fractal Analytics",
    title: "Applied Data Scientist — Decision Sciences",
    roleType: "FULL_TIME",
    domain: "DATA_SCIENCE",
    location: "Bengaluru / Mumbai (Hybrid)",
    compensation: "₹16.5 LPA",
    description:
      "Production forecasting, propensity modeling, and causal inference pipelines.",
    minCgpa: 8.0,
    maxBacklogs: 0,
    allowedLevels: ["BSC", "BS"],
    requireExaminerReady: true,
    requiredSkillTags: ["Production ML & Data Engineering"],
  },
  {
    id: "job-razorpay-ft",
    jobCode: "DRV-2026-RAZORPAY",
    companyName: "Razorpay",
    title: "Software Development Engineer I (Backend)",
    roleType: "FULL_TIME",
    domain: "SOFTWARE_DEVELOPMENT",
    location: "Bengaluru",
    compensation: "₹22.0 LPA",
    description:
      "High-throughput payment orchestration APIs, idempotent ledgers, and microservices.",
    minCgpa: 8.2,
    maxBacklogs: 0,
    allowedLevels: ["BSC", "BS"],
    requireExaminerReady: true,
    requiredSkillTags: ["Full-Stack & Distributed SDE"],
  },
];

export function drawRandomQuestions(
  pool: BankQuestionItem[],
  count: number,
): BankQuestionItem[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export const PURGED_DEMO_EVAL_ROLLS = new Set(["123", "123456", "22F3001842"]);
export const dedupeEvaluationsByRoll = (
  list: ExaminerEvaluationRecord[],
): ExaminerEvaluationRecord[] => {
  const seen = new Set<string>();
  return list.filter((ev) => {
    const r = String(ev?.studentRoll || "")
      .trim()
      .toUpperCase();
    if (PURGED_DEMO_EVAL_ROLLS.has(r)) return false;
    if (!r) return true;
    if (seen.has(r)) return false;
    seen.add(r);
    return true;
  });
};
