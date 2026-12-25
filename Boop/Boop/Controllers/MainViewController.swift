//
//  MainViewController.swift
//  Boop
//
//  Created by Ivan on 1/26/19.
//  Copyright © 2019 OKatBest. All rights reserved.
//

import Cocoa
import SavannaKit

class MainViewController: NSViewController {

    @IBOutlet weak var editorView: SyntaxTextView!
    @IBOutlet weak var updateBuddy: UpdateBuddy!
    @IBOutlet weak var checkUpdateMenuItem: NSMenuItem!
    @IBOutlet weak var statusView: StatusView!
    
    override func viewDidLoad() {
        super.viewDidLoad()
        
        #if APPSTORE
        
        checkUpdateMenuItem.isHidden = true
        
        #endif
        
        editorView.delegate = self
        
        editorView.contentTextView.selectedTextAttributes = [.backgroundColor:NSColor(red:0.19, green:0.44, blue:0.71, alpha:1.0), .foregroundColor: NSColor.white]
        
        let dropView = FileDropView(frame: editorView.bounds)
        dropView.autoresizingMask = [.width, .height]
        dropView.onDrop = { [weak self] files in
            self?.open(files: files)
        }
        editorView.addSubview(dropView)
        
    }
    @IBAction func openHelp(_ sender: Any) {
        open(url: "https://boop.okat.best/docs/")
    }
    
    
    @IBAction func openScripts(_ sender: Any) {
        open(url: "https://boop.okat.best/scripts/")
    }
    
    
    func open(url: String) {
        guard let url = URL(string: url) else {
            assertionFailure("Could not generate help URL.")
            return
        }
        NSWorkspace.shared.open(url)
    }
    
    /// Replaces the text with the content of the files, DER encoded certificates
    /// are shown as PEM. If a file is neither, the editor stays as it is.
    func open(files: [URL]) {
        var text = ""
        var isConverted = false
        for file in files {
            var content = try? String(contentsOf: file, encoding: .utf8)
            if content == nil {
                content = pem(fromCertificate: file)
                isConverted = true
            }
            guard let content = content else {
                statusView.setStatus(.error("Unsupported file: \(file.lastPathComponent)"))
                return
            }
            if let last = text.last, !last.isNewline {
                text += "\n"
            }
            text += content
        }
        setText(text)
        if isConverted {
            statusView.setStatus(.info("Converted from DER to PEM"))
        }
    }
    
    private func pem(fromCertificate file: URL) -> String? {
        guard let der = try? Data(contentsOf: file),
              SecCertificateCreateWithData(nil, der as CFData) != nil else {
            return nil
        }
        let base64 = der.base64EncodedString(options: [.lineLength64Characters, .endLineWithLineFeed])
        return "-----BEGIN CERTIFICATE-----\n\(base64)\n-----END CERTIFICATE-----\n"
    }
    
    @IBAction func clear(_ sender: Any) {
        setText("")
    }
    
    public func setText(_ text: String) {
        let textView = editorView.contentTextView
        textView.textStorage?.beginEditing()
        
        let range = NSRange(location: 0, length: textView.textStorage?.length ?? textView.string.count)
        
        guard textView.shouldChangeText(in: range, replacementString: text) else {
            return
        }
        
        textView.textStorage?.replaceCharacters(in: range, with: text)
        
        textView.textStorage?.endEditing()
        textView.didChangeText()
    }
    

    @IBAction func checkForUpdates(_ sender: Any) {
        updateBuddy.check()
    }

    @IBAction func openFile(sender: AnyObject) {
        
        let dialog = NSOpenPanel();
        
        dialog.title                   = "Choose a file";
        dialog.showsHiddenFiles        = false;
        dialog.canChooseDirectories    = false;
        dialog.canCreateDirectories    = false;
        dialog.allowsMultipleSelection = false;

        if (dialog.runModal() == NSApplication.ModalResponse.OK) {
            if let pathUrl = dialog.url { // Pathname of the file
                open(files: [pathUrl])
            }
        }
        
    }
    
    @IBAction func saveFileAs(sender: AnyObject) {
        
        let dialog = NSSavePanel();
        
        dialog.title                   = "Save content as…";
        dialog.showsHiddenFiles        = false;
        dialog.showsTagField           = false;
        dialog.canCreateDirectories    = true;
        dialog.nameFieldStringValue    = "Untitled.txt"

        if (dialog.runModal() == NSApplication.ModalResponse.OK) {
            if let pathUrl = dialog.url { // Pathname of the file
                let textView = editorView.contentTextView
                let textData=textView.textStorage?.string.data(using: .utf8)
                do {
                    try textData?.write(to: pathUrl)
                } catch let error as NSError {
                    setText("Failed to save content to file '\(pathUrl.path)'. (Reason: \(error.localizedFailureReason!))")
                    // TODO: Show error in alert box
                }
            }
        }
        
    }
    
}

extension MainViewController: SyntaxTextViewDelegate {
    func theme(for appearance: NSAppearance) -> SyntaxColorTheme {
        return DefaultTheme(appearance: appearance)
    }
    func didChangeText(_ syntaxTextView: SyntaxTextView) {
        
    }
    
    func didChangeSelectedRange(_ syntaxTextView: SyntaxTextView, selectedRange: NSRange) {
        
    }
    
    func didChangeFont(_ font: Font) {
        //
    }
    
    func lexerForSource(_ source: String) -> Lexer {
        return BoopLexer()
    }
    
    
}

