' Starts the Evergreen Run Planner desktop app with no console window.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = root
On Error Resume Next
sh.Run "pythonw.exe """ & root & "\desktop\app.py""", 0, False
If Err.Number <> 0 Then
  Err.Clear
  sh.Run "python.exe """ & root & "\desktop\app.py""", 0, False
End If
If Err.Number <> 0 Then
  MsgBox "Python 3 was not found. Install it from python.org and tick 'Add Python to PATH'.", 48, "Evergreen Run Planner"
End If
