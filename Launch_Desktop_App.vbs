Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = rootDir
WshShell.Run "pythonw """ & rootDir & "\desktop\app.py""", 0, False
