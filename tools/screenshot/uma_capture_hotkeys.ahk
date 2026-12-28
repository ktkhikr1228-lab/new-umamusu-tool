; ウマ娘トレーナーガイド スクショ高速撮影＆GitHub送信ツール (AutoHotkey v2)
; 配置先: tools/screenshot/uma_capture_hotkeys.ahk
;
; 特徴:
; - PowerShellを毎回起動せず、GDI+ (gdiplus.dll) で直接PNG保存するため連打可能
; - 画面端のミニGUIでイベント名・レース名・脚質・撮影枚数を確認・変更可能
; - F8: 超おすすめ撮影 / F9: おすすめ撮影 / F7: 直前1枚削除(Undo) / F6: 次の脚質へ
; - 撮り終わったら「GitHubへ送信」ボタン(またはF10)で一括push -> GitHub Actionsが自動抽出＆PR作成
; ※ゲームへの操作入力は一切行いません。

#Requires AutoHotkey v2.0
#SingleInstance Force
DllCall("SetProcessDPIAware")

; ===== 設定 =====
ScriptDir := A_ScriptDir
StateFile := ScriptDir . "\capture_state.ini"
ShotsRoot := EnvGet("USERPROFILE") . "\uma-shots"
WindowTitle := "UmamusumePrettyDerby_Jpn"

Strategies := ["nige", "senkou", "sashi", "oikomi"]
StrategyDirs := Map("nige", "1_nige", "senkou", "2_senkou", "sashi", "3_sashi", "oikomi", "4_oikomi")
StrategyLabels := Map("nige", "逃げ", "senkou", "先行", "sashi", "差し", "oikomi", "追込")

; 前回のイベント名・レース名を読み込み
CurrentEvent := IniRead(StateFile, "State", "Event", "")
if (CurrentEvent = "") {
    EventTxt := ScriptDir . "\current_event.txt"
    if FileExist(EventTxt) {
        CurrentEvent := Trim(FileRead(EventTxt, "UTF-8"), " `t`r`n")
    }
    if (CurrentEvent = "") {
        CurrentEvent := FormatTime(, "yyyy-MM") . "_CM"
    }
}
CurrentRace := IniRead(StateFile, "State", "Race", "東京 芝 2400m")
CurrentStrategyIndex := 1
CapturedFiles := []

; ===== GDI+ 初期化 (高速PNG保存用) =====
GdipModule := DllCall("LoadLibrary", "Str", "gdiplus", "Ptr")
GdipToken := 0
StartupInput := Buffer(24, 0)
NumPut("UInt", 1, StartupInput, 0)
DllCall("gdiplus\GdiplusStartup", "Ptr*", &GdipToken, "Ptr", StartupInput, "Ptr", 0)
OnExit(CleanupGdiPlus)

CleanupGdiPlus(*) {
    global GdipToken, GdipModule
    if (GdipToken) {
        DllCall("gdiplus\GdiplusShutdown", "Ptr", GdipToken)
    }
    if (GdipModule) {
        DllCall("FreeLibrary", "Ptr", GdipModule)
    }
}

; ===== ミニGUI構築 =====
MainGui := Gui("+AlwaysOnTop -MaximizeBox +ToolWindow", "Uma Capture")
MainGui.SetFont("s9", "Yu Gothic UI")

MainGui.AddText("xm ym w52", "イベント")
EdEvent := MainGui.AddEdit("x+4 yp-3 w170", CurrentEvent)
EdEvent.OnEvent("Change", OnMetaChanged)

MainGui.AddText("xm y+8 w52", "レース名")
EdRace := MainGui.AddEdit("x+4 yp-3 w170", CurrentRace)
EdRace.OnEvent("Change", OnMetaChanged)

BtnStrat := Map()
BtnStrat["nige"]   := MainGui.AddButton("xm y+10 w54", "逃げ")
BtnStrat["senkou"] := MainGui.AddButton("x+4 yp w54", "先行")
BtnStrat["sashi"]  := MainGui.AddButton("x+4 yp w54", "差し")
BtnStrat["oikomi"] := MainGui.AddButton("x+4 yp w54", "追込")

for key, btn in BtnStrat {
    btn.OnEvent("Click", MakeStrategyClickHandler(key))
}

TxtStatus := MainGui.AddText("xm y+8 w228 c0055AA", "")
TxtCount  := MainGui.AddText("xm y+2 w228 c444444", "")

MainGui.AddText("xm y+6 w228 c666666", "F8:超おすすめ / F9:おすすめ / F7:戻す / F6:次脚質")

BtnUndo   := MainGui.AddButton("xm y+6 w72", "戻す (F7)")
BtnOpen   := MainGui.AddButton("x+4 yp w72", "フォルダ")
BtnUpload := MainGui.AddButton("x+4 yp w76", "送信 (F10)")

BtnUndo.OnEvent("Click", (*) => UndoLastCapture())
BtnOpen.OnEvent("Click", (*) => OpenEventFolder())
BtnUpload.OnEvent("Click", (*) => UploadToGitHub())

MainGui.OnEvent("Close", (*) => ExitApp())

; 画面右上に表示
MainGui.Show("NoActivate x" . (A_ScreenWidth - 270) . " y16")
RefreshUI()

MakeStrategyClickHandler(strategyKey) {
    return (*) => SetStrategyByKey(strategyKey)
}

OnMetaChanged(*) {
    global CurrentEvent, CurrentRace, StateFile
    CurrentEvent := Trim(EdEvent.Value)
    CurrentRace := Trim(EdRace.Value)
    IniWrite(CurrentEvent, StateFile, "State", "Event")
    IniWrite(CurrentRace, StateFile, "State", "Race")
    RefreshUI()
}

GetCurrentStrategy() {
    global Strategies, CurrentStrategyIndex
    return Strategies[CurrentStrategyIndex]
}

SetStrategyByKey(key) {
    global Strategies, CurrentStrategyIndex
    for idx, val in Strategies {
        if (val = key) {
            CurrentStrategyIndex := idx
            SoundBeep(820, 60)
            RefreshUI()
            return
        }
    }
}

NextStrategy() {
    global Strategies, CurrentStrategyIndex
    CurrentStrategyIndex := Mod(CurrentStrategyIndex, Strategies.Length) + 1
    SoundBeep(880, 60)
    RefreshUI()
}

CountFilesInDir(dirPath) {
    if !DirExist(dirPath)
        return 0
    cnt := 0
    Loop Files, dirPath . "\*.png" {
        cnt += 1
    }
    return cnt
}

RefreshUI() {
    global CurrentEvent, StrategyLabels, StrategyDirs, ShotsRoot
    strat := GetCurrentStrategy()
    stratDir := ShotsRoot . "\" . CurrentEvent . "\" . StrategyDirs[strat]
    superCnt := CountFilesInDir(stratDir . "\super")
    recCnt := CountFilesInDir(stratDir . "\recommended")

    TxtStatus.Value := "現在: 【" . StrategyLabels[strat] . "】"
    TxtCount.Value := "超おすすめ: " . superCnt . "枚 / おすすめ: " . recCnt . "枚"
}

FindGameWindow() {
    global WindowTitle
    hwnd := WinExist(WindowTitle)
    if (hwnd)
        return hwnd
    SetTitleMatchMode(2)
    return WinExist("Umamusume")
}

SaveHBitmapAsPng(hBitmap, filePath) {
    ; PNG encoder CLSID: {557CF406-1A04-11D3-9A73-0000F81EF32E}
    clsid := Buffer(16, 0)
    DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)

    pBitmap := 0
    status := DllCall("gdiplus\GdipCreateBitmapFromHBITMAP", "Ptr", hBitmap, "Ptr", 0, "Ptr*", &pBitmap)
    if (status != 0 || !pBitmap)
        return false

    saveStatus := DllCall("gdiplus\GdipSaveImageToFile", "Ptr", pBitmap, "WStr", filePath, "Ptr", clsid, "Ptr", 0)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", pBitmap)
    return (saveStatus = 0)
}

CaptureTier(tier) {
    global CurrentEvent, ShotsRoot, StrategyDirs, CapturedFiles
    if (CurrentEvent = "") {
        SoundBeep(400, 300)
        MsgBox("イベント名を入力してください（例: 2027-01_CM）", "Uma Capture", "Icon!")
        return
    }

    hwnd := FindGameWindow()
    if (!hwnd) {
        SoundBeep(400, 300)
        ToolTip("ウマ娘のウィンドウが見つかりません", A_ScreenWidth - 270, 210, 2)
        SetTimer(() => ToolTip(, , , 2), -1800)
        return
    }

    rect := Buffer(16, 0)
    DllCall("GetWindowRect", "Ptr", hwnd, "Ptr", rect)
    left := NumGet(rect, 0, "Int")
    top := NumGet(rect, 4, "Int")
    right := NumGet(rect, 8, "Int")
    bottom := NumGet(rect, 12, "Int")
    width := right - left
    height := bottom - top
    if (width <= 0 || height <= 0) {
        SoundBeep(400, 300)
        return
    }

    hdcScreen := DllCall("GetDC", "Ptr", 0, "Ptr")
    hdcMem := DllCall("CreateCompatibleDC", "Ptr", hdcScreen, "Ptr")
    hBitmap := DllCall("CreateCompatibleBitmap", "Ptr", hdcScreen, "Int", width, "Int", height, "Ptr")
    hOld := DllCall("SelectObject", "Ptr", hdcMem, "Ptr", hBitmap, "Ptr")
    ; SRCCOPY = 0x00CC0020
    DllCall("BitBlt", "Ptr", hdcMem, "Int", 0, "Int", 0, "Int", width, "Int", height, "Ptr", hdcScreen, "Int", left, "Int", top, "UInt", 0x00CC0020)
    DllCall("SelectObject", "Ptr", hdcMem, "Ptr", hOld, "Ptr")

    strat := GetCurrentStrategy()
    outDir := ShotsRoot . "\" . CurrentEvent . "\" . StrategyDirs[strat] . "\" . tier
    DirCreate(outDir)
    timestamp := FormatTime(, "yyyyMMdd_HHmmss") . "_" . A_MSec
    outFile := outDir . "\" . timestamp . ".png"

    ok := SaveHBitmapAsPng(hBitmap, outFile)

    DllCall("DeleteObject", "Ptr", hBitmap)
    DllCall("DeleteDC", "Ptr", hdcMem)
    DllCall("ReleaseDC", "Ptr", 0, "Ptr", hdcScreen)

    if (ok) {
        CapturedFiles.Push(outFile)
        SoundBeep(tier = "super" ? 1100 : 950, 70)
        RefreshUI()
    } else {
        SoundBeep(400, 300)
    }
}

UndoLastCapture() {
    global CapturedFiles
    if (CapturedFiles.Length = 0) {
        SoundBeep(500, 120)
        return
    }
    lastFile := CapturedFiles.Pop()
    if FileExist(lastFile) {
        FileDelete(lastFile)
        SoundBeep(650, 80)
        RefreshUI()
    }
}

OpenEventFolder() {
    global ShotsRoot, CurrentEvent
    target := ShotsRoot . "\" . CurrentEvent
    DirCreate(target)
    Run('explorer.exe "' . target . '"')
}

UploadToGitHub() {
    global ScriptDir, CurrentEvent, CurrentRace, ShotsRoot
    if (CurrentEvent = "" || CurrentRace = "") {
        MsgBox("イベント名とレース名を入力してください。", "Uma Capture", "Icon!")
        return
    }
    eventDir := ShotsRoot . "\" . CurrentEvent
    if !DirExist(eventDir) {
        MsgBox("撮影フォルダが見つかりません:`n" . eventDir, "Uma Capture", "Icon!")
        return
    }
    ps1 := ScriptDir . "\upload_to_intake.ps1"
    if !FileExist(ps1) {
        MsgBox("送信スクリプトが見つかりません:`n" . ps1, "Uma Capture", "Icon!")
        return
    }
    res := MsgBox(
        "以下の内容でGitHubへ送信し、自動抽出＆PR作成を開始しますか？`n`n"
        . "イベント: " . CurrentEvent . "`n"
        . "レース名: " . CurrentRace . "`n"
        . "フォルダ: " . eventDir,
        "GitHubへ送信",
        "YesNo Icon?"
    )
    if (res != "Yes")
        return

    cmd := 'powershell -NoProfile -ExecutionPolicy Bypass -File "' . ps1 . '" -Event "' . CurrentEvent . '" -Race "' . CurrentRace . '"'
    Run(cmd)
}

; ===== ホットキー =====
F8::CaptureTier("super")
F9::CaptureTier("recommended")
F7::UndoLastCapture()
F6::NextStrategy()
F10::UploadToGitHub()

; 既存ショートカット互換
^!1::SetStrategyByKey("nige")
^!2::SetStrategyByKey("senkou")
^!3::SetStrategyByKey("sashi")
^!4::SetStrategyByKey("oikomi")
^!0::ExitApp()
