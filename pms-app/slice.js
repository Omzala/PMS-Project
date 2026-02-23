const fs=require('fs');
const code=fs.readFileSync('src/pages/hod/TasksPage.jsx','utf8');
const idx=71895;
console.log(code.slice(idx-200, idx+80));
