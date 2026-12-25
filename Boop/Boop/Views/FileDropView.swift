//
//  FileDropView.swift
//  Boop
//

import Cocoa

/// Transparent view on top of the editor that accepts dropped files. The
/// editor's text view registers for files as well, but cannot read them.
class FileDropView: NSView {

    var onDrop: (([URL]) -> Void)?

    override init(frame: NSRect) {
        super.init(frame: frame)
        registerForDraggedTypes([.fileURL])
    }

    required init?(coder decoder: NSCoder) {
        super.init(coder: decoder)
        registerForDraggedTypes([.fileURL])
    }

    // Leave the mouse to the editor, this does not affect dragging.
    override func hitTest(_ point: NSPoint) -> NSView? {
        return nil
    }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        return .copy
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        guard let files = sender.draggingPasteboard.readObjects(
            forClasses: [NSURL.self],
            options: [.urlReadingFileURLsOnly: true]
        ) as? [URL], !files.isEmpty else {
            return false
        }

        onDrop?(files)
        return true
    }

}
