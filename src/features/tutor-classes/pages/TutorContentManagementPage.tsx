import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, App, Button, Empty, Form, Input, InputNumber, Modal, Popconfirm, Radio, Select,
  Spin, Switch, Tabs, Tag, Tooltip, Typography, Upload,
} from "antd";
import {
  ArrowLeftOutlined, BookOutlined, DeleteOutlined, EditOutlined, FileTextOutlined,
  LinkOutlined, PlusOutlined, ArrowUpOutlined, ArrowDownOutlined, VideoCameraOutlined,
} from "@ant-design/icons";
import { Link, useParams } from "react-router-dom";
import TutorWorkspaceLayout from "../../../components/layout/TutorWorkspaceLayout";
import { getClassDetails } from "../../classes/api/classApi";
import { isAllowedVideoUrl, isStoredMaterialFile } from "../../classes/material-source";
import { normalizeApiError } from "@/api/apiError";
import type { ClassCatalogItem } from "../../classes/types";
import {
  MATERIAL_UPLOAD_LIMITS, createChapter, createLesson, createMaterial, deleteChapter,
  materialExtensionAllowed,
  deleteLesson, deleteMaterial, getTutorOutline, reorderChapters, reorderLessons,
  swapMaterialOrder, updateChapter, updateLesson, updateMaterial, uploadMaterial,
} from "../api/tutorClassApi";
import type { ContentVisibility, MaterialKind, TutorChapter, TutorLesson, TutorMaterial, TutorOutline } from "../types";
import { contentErrorText, isStaleContentState } from "../utils/tutorErrorText";

type Editor = { kind: "chapter"; item?: TutorChapter } | { kind: "lesson"; chapter: TutorChapter; item?: TutorLesson } | { kind: "material"; lesson: TutorLesson; item?: TutorMaterial };

// ChapterService.validateContentTitle rejects a chapter or lesson title over 150 characters.
// Material titles are TEXT on the server and carry no such cap.
const CONTENT_TITLE_LIMIT = 150;

function ReorderControls({ label, locked, first, last, move }: {
  label: string;
  locked: boolean;
  first: boolean;
  last: boolean;
  move: (direction: -1 | 1) => void;
}) {
  return <div className="tutor-reorder-buttons" role="group" aria-label={`Reorder ${label}`}>
    <span>Reorder</span>
    <Button aria-label={`Move ${label} up`} title="Move up" icon={<ArrowUpOutlined />}
      disabled={locked || first} onClick={() => move(-1)} />
    <Button aria-label={`Move ${label} down`} title="Move down" icon={<ArrowDownOutlined />}
      disabled={locked || last} onClick={() => move(1)} />
  </div>;
}

export default function TutorContentManagementPage() {
  const { classId = "" } = useParams();
  return <TutorContentManagementView key={classId} classId={classId} />;
}

function TutorContentManagementView({ classId }: { classId: string }) {
  const { message } = App.useApp();
  const [classDetails, setClassDetails] = useState<ClassCatalogItem>();
  const [outline, setOutline] = useState<TutorOutline>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [editor, setEditor] = useState<Editor>();
  const [saving, setSaving] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [uploadFile, setUploadFile] = useState<File>();
  const [lastSaved, setLastSaved] = useState<string>();
  // Every write ends in an outline re-read, so a second write started against the rows still
  // on screen would race the first one. One content mutation at a time, with its own spinner.
  const [busy, setBusy] = useState<string>();
  const [form] = Form.useForm();
  const [reload, setReload] = useState(0);

  const refresh = useCallback(() => { setLoading(true); setReload((value) => value + 1); }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getClassDetails(classId, controller.signal),
      getTutorOutline(classId, controller.signal),
    ])
      .then(([details, result]) => {
        if (controller.signal.aborted) return;
        if (details.class_id !== classId || (details.status !== "ACTIVE" && details.status !== "ARCHIVED")) {
          throw new Error("The LMS did not verify this class status.");
        }
        setClassDetails(details);
        setOutline(result);
        setError(undefined);
        setPermissionDenied(false);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (normalizeApiError(cause).status === 403) setPermissionDenied(true);
        setError(contentErrorText(cause));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [classId, reload]);

  const totals = useMemo(() => ({
    chapters: outline?.chapters.length ?? 0,
    lessons: outline?.chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0) ?? 0,
    materials: outline?.chapters.reduce((sum, chapter) => sum + chapter.lessons.reduce((count, lesson) => count + lesson.materials.length, 0), 0) ?? 0,
  }), [outline]);

  function openEditor(next: Editor) {
    if (!canWrite) return;
    setUploadFile(undefined);
    setEditor(next);
  }

  useEffect(() => {
    if (!editor) return;
    form.resetFields();
    if (editor.kind === "chapter") {
      form.setFieldsValue(editor.item ? {
        title: editor.item.title, description: editor.item.description,
        status: editor.item.status,
      } : { status: "PUBLISHED" });
    } else if (editor.kind === "lesson") {
      form.setFieldsValue(editor.item ? {
        title: editor.item.title, description: editor.item.description,
        estimated_duration: editor.item.estimated_duration,
        status: editor.item.status,
      } : { estimated_duration: 30, status: "PUBLISHED" });
    } else {
      form.setFieldsValue(editor.item ? {
        title: editor.item.title, status: editor.item.status,
        material_type: editor.item.material_type,
        content: editor.item.content, file_url: editor.item.file_url,
      } : { status: "PUBLISHED", material_type: "TEXT", video_source: "UPLOAD" });
    }
  }, [editor, form]);

  async function saveEditor() {
    if (!canWrite) return;
    if (!editor) return;
    const values = await form.validateFields().catch(() => undefined);
    if (!values) return;
    setSaving(true);
    try {
      if (editor.kind === "chapter") {
        if (editor.item) await updateChapter(editor.item.chapter_id, values);
        else await createChapter(classId, values);
      }
      if (editor.kind === "lesson") {
        if (editor.item) await updateLesson(editor.item.lesson_id, values);
        else await createLesson(editor.chapter.chapter_id, values);
      }
      if (editor.kind === "material") {
        if (editor.item) {
          // material_type is not patchable, and a stored asset key may not travel through a
          // JSON patch, so only the fields the server accepts for this row are sent.
          const patch = {
            title: values.title,
            status: values.status,
            ...(editor.item.material_type === "TEXT" ? { content: values.content } : {}),
            ...(canPatchFileUrl(editor.item) ? { file_url: values.file_url } : {}),
          };
          await updateMaterial(editor.item.material_id, patch);
        } else if (values.material_type === "VIDEO" && values.video_source === "LINK") {
          // The JSON path is the only way to publish a video students can actually play:
          // uploaded files are served as attachments, never streamed inline.
          await createMaterial(editor.lesson.lesson_id, {
            title: values.title,
            material_type: "VIDEO",
            status: values.status,
            file_url: values.file_url,
          });
        } else if (values.material_type === "DOCUMENT" || values.material_type === "VIDEO") {
          if (!uploadFile) throw new Error("Choose a file to upload with this material.");
          await uploadMaterial(editor.lesson.lesson_id, { title: values.title, material_type: values.material_type, status: values.status }, uploadFile);
        } else {
          await createMaterial(editor.lesson.lesson_id, {
            title: values.title,
            material_type: values.material_type,
            status: values.status,
            ...(values.material_type === "TEXT" ? { content: values.content } : { file_url: values.file_url }),
          });
        }
      }
      message.success(`${editor.item ? "Changes saved for" : "Added"} ${editor.kind === "chapter" ? "chapter" : editor.kind === "lesson" ? "lesson" : "material"}.`);
      const parentNotice = values.status === "PUBLISHED" ? hiddenParentNotice(editor) : undefined;
      if (parentNotice) message.info(parentNotice);
      setLastSaved(new Date().toLocaleTimeString());
      setEditor(undefined);
      refresh();
    } catch (cause) {
      if (denyIfForbidden(cause)) return;
      message.error(contentErrorText(cause));
      if (isStaleContentState(cause)) refresh();
    }
    finally { setSaving(false); }
  }

  function hiddenParentNotice(target: Editor): string | undefined {
    if (target.kind === "lesson" && target.chapter.status === "HIDDEN") {
      return `Students still cannot open this lesson while the chapter “${target.chapter.title}” is hidden.`;
    }
    if (target.kind === "material") {
      const chapter = outline?.chapters.find((item) => item.lessons.some((lesson) => lesson.lesson_id === target.lesson.lesson_id));
      if (chapter?.status === "HIDDEN") return `Students still cannot open this material while the chapter “${chapter.title}” is hidden.`;
      if (target.lesson.status === "HIDDEN") return `Students still cannot open this material while the lesson “${target.lesson.title}” is hidden.`;
    }
    return undefined;
  }

  function denyIfForbidden(cause: unknown) {
    if (normalizeApiError(cause).status !== 403) return false;
    setPermissionDenied(true);
    setEditor(undefined);
    message.error(contentErrorText(cause));
    return true;
  }

  async function toggleVisibility(kind: "chapter" | "lesson" | "material", id: string, published: boolean) {
    if (!canWrite) return;
    if (busy) return;
    const status: ContentVisibility = published ? "PUBLISHED" : "HIDDEN";
    setBusy(`visibility:${id}`);
    try {
      if (kind === "chapter") await updateChapter(id, { status });
      if (kind === "lesson") await updateLesson(id, { status });
      if (kind === "material") await updateMaterial(id, { status });
      if (status === "PUBLISHED") {
        const notice = kind === "chapter" ? undefined : hiddenParentNotice(visibilityTarget(kind, id));
        if (notice) message.info(notice);
      }
      setLastSaved(new Date().toLocaleTimeString());
      refresh();
    } catch (cause) {
      if (denyIfForbidden(cause)) return;
      message.error(contentErrorText(cause));
      if (isStaleContentState(cause)) refresh();
    } finally { setBusy(undefined); }
  }

  function visibilityTarget(kind: "lesson" | "material", id: string): Editor {
    const chapter = outline?.chapters.find((item) => item.lessons.some((lesson) =>
      kind === "lesson" ? lesson.lesson_id === id : lesson.materials.some((entry) => entry.material_id === id),
    ));
    const lesson = chapter?.lessons.find((item) =>
      kind === "lesson" ? item.lesson_id === id : item.materials.some((entry) => entry.material_id === id),
    );
    if (!chapter || !lesson) return { kind: "chapter" };
    return kind === "lesson" ? { kind: "lesson", chapter, item: lesson } : { kind: "material", lesson };
  }

  async function remove(kind: "chapter" | "lesson" | "material", id: string) {
    if (!canWrite) return;
    if (busy) return;
    setBusy(`delete:${id}`);
    try {
      if (kind === "chapter") await deleteChapter(id);
      if (kind === "lesson") await deleteLesson(id);
      if (kind === "material") await deleteMaterial(id);
      message.success(`${kind[0].toUpperCase()}${kind.slice(1)} deleted.`);
      setLastSaved(new Date().toLocaleTimeString());
      refresh();
    } catch (cause) {
      if (denyIfForbidden(cause)) return;
      message.error(contentErrorText(cause));
      if (isStaleContentState(cause)) refresh();
    } finally { setBusy(undefined); }
  }

  async function moveChapter(index: number, offset: -1 | 1) {
    if (!canWrite) return;
    if (!outline || busy) return;
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= outline.chapters.length) return;
    const items = [...outline.chapters];
    [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
    setBusy("order:chapters");
    try { await reorderChapters(classId, items.map((item) => item.chapter_id)); setLastSaved(new Date().toLocaleTimeString()); refresh(); }
    catch (cause) { if (!denyIfForbidden(cause)) { message.error(contentErrorText(cause)); refresh(); } }
    finally { setBusy(undefined); }
  }

  async function moveLesson(chapter: TutorChapter, index: number, offset: -1 | 1) {
    if (!canWrite) return;
    if (busy) return;
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= chapter.lessons.length) return;
    const items = [...chapter.lessons];
    [items[index], items[nextIndex]] = [items[nextIndex], items[index]];
    setBusy(`order:${chapter.chapter_id}`);
    try { await reorderLessons(chapter.chapter_id, items.map((item) => item.lesson_id)); setLastSaved(new Date().toLocaleTimeString()); refresh(); }
    catch (cause) { if (!denyIfForbidden(cause)) { message.error(contentErrorText(cause)); refresh(); } }
    finally { setBusy(undefined); }
  }

  // The API has no material order endpoint, so a swap is two independent PATCHes. If only one
  // of them lands, the positions on screen are no longer the stored ones: re-read the outline.
  async function moveMaterial(lesson: TutorLesson, index: number, offset: -1 | 1) {
    if (!canWrite) return;
    if (busy) return;
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= lesson.materials.length) return;
    setBusy(`order:${lesson.lesson_id}`);
    try { await swapMaterialOrder(lesson.materials[index], lesson.materials[nextIndex]); setLastSaved(new Date().toLocaleTimeString()); refresh(); }
    catch (cause) { if (!denyIfForbidden(cause)) { message.error(contentErrorText(cause)); refresh(); } }
    finally { setBusy(undefined); }
  }

  function linkField(label: string, video: boolean) {
    return (
      <Form.Item
        name="file_url"
        label={label}
        rules={video
          // ChapterService only trusts a known player host or a direct stream file extension.
          ? [{ required: true }, { validator: (_, value) => isAllowedVideoUrl(value) ? Promise.resolve() : Promise.reject(new Error("Use a YouTube or Vimeo link, or a direct HTTPS .mp4/.webm address.")) }]
          : [{ required: true }, { type: "url" }, { pattern: /^https:\/\//i, message: "Use an HTTPS link." }]}
      >
        <Input placeholder={video ? "https://youtube.com/watch?v=..." : "https://example.com/resource"} />
      </Form.Item>
    );
  }

  function uploadField(kind: "DOCUMENT" | "VIDEO") {
    const limit = MATERIAL_UPLOAD_LIMITS[kind];
    return (
      <Form.Item label="File" required extra={limit.label}>
        <Upload
          accept={limit.accept}
          maxCount={1}
          fileList={uploadFile ? [{ uid: "upload", name: uploadFile.name }] : []}
          beforeUpload={(file) => {
            if (!materialExtensionAllowed(kind, file.name)) {
              message.error("That file type is not supported for this material kind.");
              return Upload.LIST_IGNORE;
            }
            if (file.size > limit.maxBytes) {
              message.error(`This ${kind.toLowerCase()} file is larger than ${Math.round(limit.maxBytes / (1024 * 1024))} MB.`);
              return Upload.LIST_IGNORE;
            }
            setUploadFile(file);
            return false;
          }}
          onRemove={() => { setUploadFile(undefined); return true; }}
        >
          <Button icon={<PlusOutlined />}>Choose file</Button>
        </Upload>
      </Form.Item>
    );
  }

  const archived = classDetails?.status === "ARCHIVED";
  const canWrite = !loading && !error && !permissionDenied && classDetails?.status === "ACTIVE";
  const writeLocked = Boolean(busy) || !canWrite;

  return (
    <TutorWorkspaceLayout currentPage="Content Management">
      <main className="tutor-page tutor-content-page">
        <Link className="tutor-page__back" to={`/tutor/classes/${classId}`}><ArrowLeftOutlined /> Back to Class Detail</Link>
        <div className="tutor-page__heading">
          <div><Typography.Title level={2}>Content Management</Typography.Title><Typography.Paragraph type="secondary">{archived ? "Read-only curriculum view for this archived class." : "Organize chapters, lessons and materials for your classes."}</Typography.Paragraph></div>
          {!permissionDenied && !archived && <Button type="primary" icon={<PlusOutlined />} disabled={writeLocked} onClick={() => openEditor({ kind: "chapter" })}>Add Chapter</Button>}
        </div>
        {error && !permissionDenied && <Alert type="error" showIcon title="Could not load class content" description={error} action={<Button onClick={refresh}>Retry</Button>} />}
        {loading ? <div className="tutor-page__loading"><Spin /></div> : permissionDenied ? (
          <Alert
            type="warning"
            showIcon
            title="Class content is not available to your account"
            description="The LMS refused this class, so no chapter, lesson or material is listed or editable. Content writes belong to the tutor assigned to the class."
          />
        ) : outline && classDetails ? <>
          <section className="tutor-content-classbar">
            <div className="tutor-content-classbar__icon"><BookOutlined /></div>
            <div><span>{archived ? "Viewing archived curriculum for" : "Editing curriculum for"}</span><strong>{classDetails.title}</strong></div>
            <Tag>{classDetails.class_code}</Tag>
            {archived && <Tag color="default">ARCHIVED</Tag>}
            <Link to={`/tutor/classes/${classId}`}><Button>Open class</Button></Link>
          </section>
          <div className="tutor-content-summary"><div><strong>Curriculum</strong><span>{totals.chapters} chapters · {totals.lessons} lessons · {totals.materials} materials</span></div><span className="tutor-content-summary__saved">{archived ? "Read-only (class archived)" : lastSaved ? `Last change accepted at ${lastSaved}` : "No changes made in this session"}</span></div>
          {archived ? (
            <Alert
              className="tutor-content-tip"
              type="warning"
              showIcon
              title="This class is archived and read-only"
              description="Adding, editing, reordering, visibility toggles, and deleting content are disabled while archived. Restore the class to Active in Class Settings to make changes."
            />
          ) : (
            <Alert className="tutor-content-tip" type="info" showIcon title="New content is published by default. Hidden parents make all nested content inaccessible to students." />
          )}
          {outline.chapters.length === 0 ? <Empty description={archived ? "No chapters in this archived class." : "No chapters yet. Add a chapter to start the curriculum."} /> : (
            <div className="tutor-chapter-list">
              {outline.chapters.map((chapter, chapterIndex) => (
                <section className="tutor-chapter-card" key={chapter.chapter_id}>
                  <header className="tutor-chapter-card__header">
                    <div className="tutor-chapter-card__title"><strong>Chapter {chapterIndex + 1} · {chapter.title}</strong><span>{chapter.lessons.length} lessons · {chapter.lessons.reduce((sum, lesson) => sum + lesson.materials.length, 0)} materials</span></div>
                    <ReorderControls label={chapter.title} locked={writeLocked} first={chapterIndex === 0}
                            last={chapterIndex === outline.chapters.length - 1} move={direction => moveChapter(chapterIndex, direction)} />
                    <div className="tutor-content-actions"><VisibilitySwitch status={chapter.status} pending={busy === `visibility:${chapter.chapter_id}`} disabled={writeLocked} onChange={(value) => toggleVisibility("chapter", chapter.chapter_id, value)} />{!archived && <Button icon={<PlusOutlined />} disabled={writeLocked} onClick={() => openEditor({ kind: "lesson", chapter })}>Add Lesson</Button>}{!archived && <Button type="text" icon={<EditOutlined />} disabled={writeLocked} aria-label={`Edit ${chapter.title}`} onClick={() => openEditor({ kind: "chapter", item: chapter })} />}{!archived && <Tooltip title="Delete chapter"><Popconfirm title="Delete this chapter and its contents?" description="The backend will keep it if learning records depend on it." onConfirm={() => remove("chapter", chapter.chapter_id)}><Button type="text" danger icon={<DeleteOutlined />} disabled={writeLocked} aria-label={`Delete ${chapter.title}`} /></Popconfirm></Tooltip>}</div>
                  </header>
                  {chapter.lessons.length > 0 && <div className="tutor-lesson-list">
                    {chapter.lessons.map((lesson, lessonIndex) => (
                      <article className="tutor-lesson-card" key={lesson.lesson_id}>
                        <header className="tutor-lesson-card__header">
                          <div className="tutor-chapter-card__title"><strong>{chapterIndex + 1}.{lessonIndex + 1} · {lesson.title}</strong><span>{lesson.estimated_duration ?? "—"} mins{lesson.status === "HIDDEN" ? " · Hidden from students" : ""}{chapter.status === "HIDDEN" && lesson.status === "PUBLISHED" ? " · Published, but hidden with its chapter" : ""}</span></div>
                          <ReorderControls label={lesson.title} locked={writeLocked} first={lessonIndex === 0}
                            last={lessonIndex === chapter.lessons.length - 1} move={direction => moveLesson(chapter, lessonIndex, direction)} />
                          <div className="tutor-content-actions"><VisibilitySwitch status={lesson.status} pending={busy === `visibility:${lesson.lesson_id}`} disabled={writeLocked} onChange={(value) => toggleVisibility("lesson", lesson.lesson_id, value)} />{!archived && <Button size="small" type="text" icon={<EditOutlined />} disabled={writeLocked} aria-label={`Edit ${lesson.title}`} onClick={() => openEditor({ kind: "lesson", chapter, item: lesson })} />}{!archived && <Popconfirm title="Delete this lesson?" onConfirm={() => remove("lesson", lesson.lesson_id)}><Button size="small" type="text" danger icon={<DeleteOutlined />} disabled={writeLocked} aria-label={`Delete ${lesson.title}`} /></Popconfirm>}</div>
                        </header>
                        {lesson.materials.length === 0 && <Typography.Text className="tutor-material-empty" type="secondary">No materials in this lesson yet.</Typography.Text>}
                        {lesson.materials.map((material, materialIndex) => <div className="tutor-material-row" key={material.material_id}>
                          <div className="tutor-material-row__summary">
                            <div className="tutor-material-row__icon">{material.material_type === "URL" ? <LinkOutlined /> : material.material_type === "VIDEO" ? <VideoCameraOutlined /> : <FileTextOutlined />}</div>
                            <div className="tutor-material-row__title"><strong>{material.title}</strong><span>{material.material_type === "TEXT" ? "Rich Text" : material.material_type}{material.material_type === "DOCUMENT" || material.material_type === "VIDEO" ? (isStoredMaterialFile(material.file_url) ? " · students download through the LMS API" : " · students open the external link") : ""}{!material.content && !material.file_url ? " · no content stored yet" : ""}{material.status === "PUBLISHED" && (chapter.status === "HIDDEN" || lesson.status === "HIDDEN") ? " · Published, but hidden with its parent" : ""}</span></div>
                          </div>
                          <ReorderControls label={material.title} locked={writeLocked} first={materialIndex === 0}
                            last={materialIndex === lesson.materials.length - 1} move={direction => moveMaterial(lesson, materialIndex, direction)} />
                          <VisibilitySwitch status={material.status} pending={busy === `visibility:${material.material_id}`} disabled={writeLocked} onChange={(value) => toggleVisibility("material", material.material_id, value)} />
                          {!archived && <Button type="text" icon={<EditOutlined />} disabled={writeLocked} aria-label={`Edit ${material.title}`} onClick={() => openEditor({ kind: "material", lesson, item: material })} />}
                          {!archived && <Popconfirm title="Delete this material?" onConfirm={() => remove("material", material.material_id)}><Button type="text" danger icon={<DeleteOutlined />} disabled={writeLocked} aria-label={`Delete ${material.title}`} /></Popconfirm>}
                        </div>)}
                        {(lesson.activities ?? []).map((activity) => (
                          <div className="tutor-activity-row" key={activity.activity_id}>
                            <div className="tutor-activity-row__meta">
                              <Tag color={activity.activity_type === "QUIZ" ? "blue" : "orange"}>
                                {activity.activity_type === "QUIZ" ? "Quiz" : "Assignment"}
                              </Tag>
                              <strong>{activity.title}</strong>
                              {activity.status && (
                                <Tag color={activity.status === "PUBLISHED" ? "green" : "default"}>{activity.status}</Tag>
                              )}
                            </div>
                            <div className="tutor-activity-row__actions">
                              {activity.activity_type === "QUIZ" ? (
                                <Link to={`/tutor/classes/${classId}/content/quiz/${activity.activity_id}`}>
                                  <Button size="small">{archived ? "View quiz & attempts" : "Edit quiz"}</Button>
                                </Link>
                              ) : (
                                <>
                                  <Link to={`/tutor/classes/${classId}/content/assignment/${activity.activity_id}`}>
                                    <Button size="small">{archived ? "View assignment" : "Edit assignment"}</Button>
                                  </Link>
                                  <Link to={`/tutor/classes/${classId}/content/assignment/${activity.activity_id}/grade`}>
                                    <Button size="small" type="primary" ghost>{archived ? "View submissions" : "Grade"}</Button>
                                  </Link>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                        {canWrite && (
                          <div className="tutor-lesson-actions">
                            <Link to={`/tutor/classes/${classId}/content/quiz/new?lessonId=${lesson.lesson_id}`}>
                              <Button size="small" icon={<PlusOutlined />} disabled={writeLocked}>Add Quiz</Button>
                            </Link>
                            <Link to={`/tutor/classes/${classId}/content/assignment/new?lessonId=${lesson.lesson_id}`}>
                              <Button size="small" icon={<PlusOutlined />} disabled={writeLocked}>Add Assignment</Button>
                            </Link>
                            <Button size="small" icon={<PlusOutlined />} disabled={writeLocked} onClick={() => openEditor({ kind: "material", lesson })}>Add Material</Button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>}
                </section>
              ))}
            </div>
          )}
        </> : <Empty description="Class content not found" />}

        <Modal
          title={editor?.item ? `Edit ${editor.kind === "chapter" ? "Chapter" : editor.kind === "lesson" ? "Lesson" : "Material"}` : editor?.kind === "chapter" ? "Add Chapter" : editor?.kind === "lesson" ? "Add Lesson" : "Add Material"}
          open={Boolean(editor) && canWrite} onCancel={() => setEditor(undefined)} onOk={saveEditor}
          confirmLoading={saving} okText={editor?.item ? "Save Changes" : editor?.kind === "chapter" ? "Add Chapter" : editor?.kind === "lesson" ? "Add Lesson" : "Add Material"}
          className="tutor-content-modal" destroyOnHidden
        >
          {editor?.kind === "lesson" && <Typography.Text type="secondary">Chapter · {editor.chapter.title}</Typography.Text>}
          {editor?.kind === "material" && <Typography.Text type="secondary">Lesson · {editor.lesson.title}</Typography.Text>}
          <Form form={form} layout="vertical" preserve={false}>
            {editor?.kind === "material" && <Form.Item noStyle shouldUpdate={(previous, current) => previous.material_type !== current.material_type}>{({ getFieldValue, setFieldValue }) => <Tabs
              activeKey={getFieldValue("material_type")}
              // The PATCH allowlist for a material has no material_type, so a stored kind is fixed.
              onChange={editor.item ? undefined : (value) => { setFieldValue("material_type", value as MaterialKind); setUploadFile(undefined); }}
              items={[
                { key: "DOCUMENT", label: "Document", disabled: Boolean(editor.item) },
                { key: "VIDEO", label: "Video", disabled: Boolean(editor.item) },
                { key: "TEXT", label: "Rich Text", disabled: Boolean(editor.item) },
                { key: "URL", label: "External Link", disabled: Boolean(editor.item) },
              ]}
            />}</Form.Item>}
            {editor?.kind === "material" && <Form.Item name="material_type" hidden><Input /></Form.Item>}
            <Form.Item
              name="title"
              label={editor?.kind === "material" ? "Material Title" : editor?.kind === "lesson" ? "Lesson Title" : "Chapter Title"}
              rules={editor?.kind === "material"
                ? [{ required: true, whitespace: true }]
                : [{ required: true, whitespace: true }, { max: CONTENT_TITLE_LIMIT, message: `Keep the title within ${CONTENT_TITLE_LIMIT} characters.` }]}
            >
              {editor?.kind === "material"
                ? <Input />
                : <Input maxLength={CONTENT_TITLE_LIMIT} showCount />}
            </Form.Item>
            {editor?.kind !== "material" && <Form.Item name="description" label="Description"><Input.TextArea rows={3} /></Form.Item>}
            {editor?.kind === "lesson" && <Form.Item name="estimated_duration" label="Duration (minutes)"><InputNumber min={0} max={1440} style={{ width: "100%" }} /></Form.Item>}
            {editor?.kind === "material" && <Form.Item noStyle shouldUpdate={(previous, current) => previous.material_type !== current.material_type || previous.video_source !== current.video_source}>{({ getFieldValue }) => {
              const materialType = getFieldValue("material_type") as MaterialKind;
              if (materialType === "TEXT") return <Form.Item name="content" label="Content" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={6} /></Form.Item>;
              if (materialType === "URL") return linkField("HTTPS link", false);
              if (editor.item) {
                // Only an external address is patchable. A stored key belongs to the upload
                // pipeline, so replacing the bytes means deleting the row and uploading again.
                return canPatchFileUrl(editor.item)
                  ? linkField(materialType === "VIDEO" ? "Video link" : "HTTPS link", materialType === "VIDEO")
                  : <Typography.Text type="secondary">The stored file is replaced by uploading a new material; the API has no in-place asset swap.</Typography.Text>;
              }
              if (materialType === "VIDEO") return <>
                <Form.Item name="video_source" label="Video source" extra="Uploaded videos are served as downloads. An external link is what students can play in the browser.">
                  <Radio.Group
                    optionType="button"
                    buttonStyle="solid"
                    options={[{ value: "UPLOAD", label: "Upload file" }, { value: "LINK", label: "External link" }]}
                    onChange={() => setUploadFile(undefined)}
                  />
                </Form.Item>
                {getFieldValue("video_source") === "LINK" ? linkField("Video link", true) : uploadField("VIDEO")}
              </>;
              return uploadField("DOCUMENT");
            }}</Form.Item>}
            <Form.Item name="status" label="Visibility" rules={[{ required: true }]}><Select options={[{ value: "PUBLISHED", label: "Published" }, { value: "HIDDEN", label: "Hidden" }]} /></Form.Item>
          </Form>
        </Modal>
      </main>
    </TutorWorkspaceLayout>
  );
}

// ChapterService accepts a file_url patch for URL rows and for VIDEO rows addressing an
// external resource. A stored key is rejected, because swapping it would orphan the file.
function canPatchFileUrl(material: TutorMaterial) {
  return material.material_type === "URL"
    || (material.material_type === "VIDEO" && !isStoredMaterialFile(material.file_url));
}

function VisibilitySwitch({ status, pending, disabled, onChange }: { status: ContentVisibility; pending?: boolean; disabled?: boolean; onChange: (published: boolean) => void }) {
  return <span className="tutor-visibility"><Switch size="small" checked={status === "PUBLISHED"} loading={pending} disabled={disabled} onChange={onChange} /><span>{status === "PUBLISHED" ? "Published" : "Hidden"}</span></span>;
}
