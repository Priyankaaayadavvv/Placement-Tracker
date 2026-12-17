export const codeLanguages = Object.freeze([
  Object.freeze({ value: 'c', label: 'C' }),
  Object.freeze({ value: 'cpp', label: 'C++' }),
  Object.freeze({ value: 'java', label: 'Java' }),
  Object.freeze({ value: 'python', label: 'Python' }),
  Object.freeze({ value: 'javascript', label: 'JavaScript' }),
]);

export const codingPracticeStarterCode = Object.freeze({
  c: `#include <stdio.h>\n\nint main(void) {\n    // Parse the input and implement the selected exercise.\n    return 0;\n}\n`,
  javascript: `const fs = require('node:fs');\nconst input = fs.readFileSync(0, 'utf8');\n\n// Parse the input and implement the selected exercise.\n`,
  python: `import sys\n\ninput_text = sys.stdin.read()\n# Parse the input and implement the selected exercise.\n`,
  java: `import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner scanner = new Scanner(System.in);\n        // Parse the input and implement the selected exercise.\n        scanner.close();\n    }\n}\n`,
  cpp: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    // Parse the input and implement the selected exercise.\n    return 0;\n}\n`,
});

export const playgroundBoilerplates = Object.freeze({
  c: `#include <stdio.h>\n\nint main(void) {\n    return 0;\n}\n`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n`,
  java: `public class Main {\n    public static void main(String[] args) {\n    }\n}\n`,
  python: `def main():\n    pass\n\n\nif __name__ == "__main__":\n    main()\n`,
  javascript: `function main() {\n}\n\nmain();\n`,
});
