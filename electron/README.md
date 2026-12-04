# Python EDU IDE — Windows Desktop орнотуу нускамасы

Долбоорду ZIP түрүндө жүктөп алгандан кийин Windows 10/11 компьютерине оффлайн орнотуучу (`Setup.exe`) түзүү үчүн:

## 1-ыкма: Бир чыкылдатуу менен (`SETUP.bat`)

1. Жүктөлгөн ZIP архивин папкага чыгарыңыз.
2. Негизги папкадагы **`SETUP.bat`** файлын эки жолу басып иштетиңиз.
3. Скрипт автоматтык түрдө:
   - Node.js бар-жогун текшерет (жок болсо `winget` аркылуу орнотот),
   - `npm install` жана Electron / Electron Builder орнотот,
   - Расмий CPython 3.12.8 (камтылган `tkinter`, `turtle`, `Tcl/Tk` менен) `runtime\python\` ичине даярдайт,
   - `release\Python_EDU_IDE_Setup_1.0.0.exe` орнотуучусун түзүп, орнотууну баштоону сунуштайт.

## 2-ыкма: Кол менен буйрук сабы аркылуу

```bash
npm install
npm install --no-save electron electron-builder
npm run dist:win
```

Түзүлгөн `Python_EDU_IDE_Setup_1.0.0.exe` орнотулгандан кийин тиркеме толук интернетсиз (оффлайн) иштейт, ал эми окуучулардын файлдары `Documents\Python_EDU_IDE_Projects` папкасында сакталат.
