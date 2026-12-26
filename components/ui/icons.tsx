// The app's icon set: Phosphor (D119), which replaced lucide-react.
//
// Each export keeps the name the code already used and draws the Phosphor icon
// that stands for the same thing, so screens read the same while every glyph
// comes from one family. Icons are 24px unless a class sizes them, regular
// weight by default; active navigation and tabs pass weight="fill" and badges
// weight="bold". Imported from Phosphor's server build, so they render in
// server and client components alike.
import type { ComponentType } from "react";
import {
  Alarm as PhAlarm,
  Archive as PhArchive,
  ArrowCounterClockwise as PhArrowCounterClockwise,
  ArrowDown as PhArrowDown,
  ArrowLeft as PhArrowLeft,
  ArrowRight as PhArrowRight,
  ArrowSquareOut as PhArrowSquareOut,
  ArrowUUpLeft as PhArrowUUpLeft,
  ArrowUp as PhArrowUp,
  ArrowsClockwise as PhArrowsClockwise,
  ArrowsDownUp as PhArrowsDownUp,
  At as PhAt,
  Bell as PhBell,
  BellRinging as PhBellRinging,
  BellSlash as PhBellSlash,
  Binoculars as PhBinoculars,
  CalendarBlank as PhCalendarBlank,
  CalendarDots as PhCalendarDots,
  CalendarPlus as PhCalendarPlus,
  CalendarX as PhCalendarX,
  CaretDown as PhCaretDown,
  CaretLeft as PhCaretLeft,
  CaretRight as PhCaretRight,
  CaretUpDown as PhCaretUpDown,
  ChartBar as PhChartBar,
  ChatCircle as PhChatCircle,
  ChatCircleDots as PhChatCircleDots,
  ChatCircleText as PhChatCircleText,
  ChatsCircle as PhChatsCircle,
  Check as PhCheck,
  CheckCircle as PhCheckCircle,
  CheckSquare as PhCheckSquare,
  Checks as PhChecks,
  Circle as PhCircle,
  CircleNotch as PhCircleNotch,
  Clipboard as PhClipboard,
  ClipboardText as PhClipboardText,
  Clock as PhClock,
  ClockCounterClockwise as PhClockCounterClockwise,
  Columns as PhColumns,
  Copy as PhCopy,
  Crown as PhCrown,
  DotsSixVertical as PhDotsSixVertical,
  DownloadSimple as PhDownloadSimple,
  Envelope as PhEnvelope,
  EnvelopeOpen as PhEnvelopeOpen,
  Eye as PhEye,
  EyeSlash as PhEyeSlash,
  File as PhFile,
  FileArrowUp as PhFileArrowUp,
  FileImage as PhFileImage,
  FileMagnifyingGlass as PhFileMagnifyingGlass,
  FileText as PhFileText,
  FileXls as PhFileXls,
  Flag as PhFlag,
  FloppyDisk as PhFloppyDisk,
  Folder as PhFolder,
  FolderPlus as PhFolderPlus,
  Gear as PhGear,
  Hand as PhHand,
  House as PhHouse,
  Image as PhImage,
  LinkSimple as PhLinkSimple,
  List as PhList,
  Lock as PhLock,
  MagnifyingGlass as PhMagnifyingGlass,
  MapPin as PhMapPin,
  Minus as PhMinus,
  Monitor as PhMonitor,
  Moon as PhMoon,
  PaperPlaneTilt as PhPaperPlaneTilt,
  PencilLine as PhPencilLine,
  PencilSimple as PhPencilSimple,
  PiggyBank as PhPiggyBank,
  PlayCircle as PhPlayCircle,
  Plus as PhPlus,
  Presentation as PhPresentation,
  Printer as PhPrinter,
  PushPin as PhPushPin,
  PushPinSlash as PhPushPinSlash,
  Receipt as PhReceipt,
  Record as PhRecord,
  Rocket as PhRocket,
  Scroll as PhScroll,
  ShareNetwork as PhShareNetwork,
  SidebarSimple as PhSidebarSimple,
  SignIn as PhSignIn,
  SignOut as PhSignOut,
  SlidersHorizontal as PhSlidersHorizontal,
  SortDescending as PhSortDescending,
  Square as PhSquare,
  SquaresFour as PhSquaresFour,
  Sun as PhSun,
  Trash as PhTrash,
  TrendDown as PhTrendDown,
  UploadSimple as PhUploadSimple,
  User as PhUser,
  UserCircle as PhUserCircle,
  UserCircleMinus as PhUserCircleMinus,
  UserCirclePlus as PhUserCirclePlus,
  UserPlus as PhUserPlus,
  Users as PhUsers,
  UsersThree as PhUsersThree,
  Wallet as PhWallet,
  Warning as PhWarning,
  WarningCircle as PhWarningCircle,
  WarningOctagon as PhWarningOctagon,
  Wrench as PhWrench,
  X as PhX,
  XCircle as PhXCircle,
  ArrowsOutCardinal as PhArrowsOutCardinal,
  Broadcast as PhBroadcast,
  ChalkboardSimple as PhChalkboardSimple,
  ChatTeardropText as PhChatTeardropText,
  CircleHalf as PhCircleHalf,
  Compass as PhCompass,
  CornersIn as PhCornersIn,
  CornersOut as PhCornersOut,
  Cursor as PhCursor,
  DoorOpen as PhDoorOpen,
  Eraser as PhEraser,
  Hash as PhHash,
  HashStraight as PhHashStraight,
  LineSegment as PhLineSegment,
  Note as PhNote,
  NotePencil as PhNotePencil,
  Paperclip as PhPaperclip,
  PencilSimpleLine as PhPencilSimpleLine,
  Question as PhQuestion,
  Rectangle as PhRectangle,
  Shapes as PhShapes,
  Smiley as PhSmiley,
  TextT as PhTextT,
  UsersFour as PhUsersFour,
  Buildings as PhBuildings,
  Funnel as PhFunnel,
} from "@phosphor-icons/react/dist/ssr";
import type { IconProps } from "@phosphor-icons/react/lib";

export type { IconProps, IconWeight } from "@phosphor-icons/react/lib";
export type IconType = ComponentType<IconProps>;

function icon(Glyph: ComponentType<IconProps>, name: string): IconType {
  const Icon = (props: IconProps) => <Glyph size={24} {...props} />;
  Icon.displayName = name;
  return Icon;
}

export const Building2 = icon(PhBuildings, "Building2");
export const AlarmClock = icon(PhAlarm, "AlarmClock");
export const Archive = icon(PhArchive, "Archive");
export const ArchiveRestore = icon(PhArrowCounterClockwise, "ArchiveRestore");
export const ArrowDown = icon(PhArrowDown, "ArrowDown");
export const ArrowDownWideNarrow = icon(PhSortDescending, "ArrowDownWideNarrow");
export const ArrowLeft = icon(PhArrowLeft, "ArrowLeft");
export const ArrowRight = icon(PhArrowRight, "ArrowRight");
export const ArrowUp = icon(PhArrowUp, "ArrowUp");
export const ArrowUpDown = icon(PhArrowsDownUp, "ArrowUpDown");
export const AtSign = icon(PhAt, "AtSign");
export const Bell = icon(PhBell, "Bell");
export const BellOff = icon(PhBellSlash, "BellOff");
export const BellRing = icon(PhBellRinging, "BellRing");
export const CalendarClock = icon(PhCalendarDots, "CalendarClock");
export const CalendarDays = icon(PhCalendarBlank, "CalendarDays");
export const CalendarPlus = icon(PhCalendarPlus, "CalendarPlus");
export const CalendarRange = icon(PhCalendarDots, "CalendarRange");
export const CalendarX = icon(PhCalendarX, "CalendarX");
export const ChartNoAxesColumn = icon(PhChartBar, "ChartNoAxesColumn");
export const Check = icon(PhCheck, "Check");
export const CheckCheck = icon(PhChecks, "CheckCheck");
export const CheckSquare = icon(PhCheckSquare, "CheckSquare");
export const ChevronDown = icon(PhCaretDown, "ChevronDown");
export const ChevronLeft = icon(PhCaretLeft, "ChevronLeft");
export const ChevronRight = icon(PhCaretRight, "ChevronRight");
export const ChevronsUpDown = icon(PhCaretUpDown, "ChevronsUpDown");
export const Circle = icon(PhCircle, "Circle");
export const CircleAlert = icon(PhWarningCircle, "CircleAlert");
export const CircleCheck = icon(PhCheckCircle, "CircleCheck");
export const CircleDot = icon(PhRecord, "CircleDot");
export const ClipboardCheck = icon(PhClipboardText, "ClipboardCheck");
export const ClipboardPaste = icon(PhClipboard, "ClipboardPaste");
export const Clock = icon(PhClock, "Clock");
export const Columns3 = icon(PhColumns, "Columns3");
export const Copy = icon(PhCopy, "Copy");
export const Crown = icon(PhCrown, "Crown");
export const Download = icon(PhDownloadSimple, "Download");
export const ExternalLink = icon(PhArrowSquareOut, "ExternalLink");
export const Eye = icon(PhEye, "Eye");
export const EyeOff = icon(PhEyeSlash, "EyeOff");
export const File = icon(PhFile, "File");
export const FileChartColumn = icon(PhChartBar, "FileChartColumn");
export const FileImage = icon(PhFileImage, "FileImage");
export const FileSearch = icon(PhFileMagnifyingGlass, "FileSearch");
export const FileSpreadsheet = icon(PhFileXls, "FileSpreadsheet");
export const FileText = icon(PhFileText, "FileText");
export const FileUp = icon(PhFileArrowUp, "FileUp");
export const Flag = icon(PhFlag, "Flag");
export const FolderKanban = icon(PhFolder, "FolderKanban");
export const FolderPlus = icon(PhFolderPlus, "FolderPlus");
export const GripVertical = icon(PhDotsSixVertical, "GripVertical");
export const Hand = icon(PhHand, "Hand");
export const History = icon(PhClockCounterClockwise, "History");
export const ImageUp = icon(PhImage, "ImageUp");
export const LayoutDashboard = icon(PhHouse, "LayoutDashboard");
export const LayoutGrid = icon(PhSquaresFour, "LayoutGrid");
export const Link2 = icon(PhLinkSimple, "Link2");
export const ListChecks = icon(PhCheckSquare, "ListChecks");
export const LoaderCircle = icon(PhCircleNotch, "LoaderCircle");
export const Lock = icon(PhLock, "Lock");
export const LogIn = icon(PhSignIn, "LogIn");
export const LogOut = icon(PhSignOut, "LogOut");
export const Mail = icon(PhEnvelope, "Mail");
export const MailCheck = icon(PhEnvelopeOpen, "MailCheck");
export const MapPin = icon(PhMapPin, "MapPin");
export const Menu = icon(PhList, "Menu");
export const MessageSquare = icon(PhChatCircle, "MessageSquare");
export const MessageSquareMore = icon(PhChatCircleDots, "MessageSquareMore");
export const MessageSquareText = icon(PhChatsCircle, "MessageSquareText");
export const MessagesSquare = icon(PhChatCircleText, "MessagesSquare");
export const Minus = icon(PhMinus, "Minus");
export const Monitor = icon(PhMonitor, "Monitor");
export const Moon = icon(PhMoon, "Moon");
export const OctagonAlert = icon(PhWarningOctagon, "OctagonAlert");
export const PanelLeftClose = icon(PhSidebarSimple, "PanelLeftClose");
export const PanelLeftOpen = icon(PhSidebarSimple, "PanelLeftOpen");
export const Pencil = icon(PhPencilSimple, "Pencil");
export const PencilLine = icon(PhPencilLine, "PencilLine");
export const PiggyBank = icon(PhPiggyBank, "PiggyBank");
export const Pin = icon(PhPushPin, "Pin");
export const PinOff = icon(PhPushPinSlash, "PinOff");
export const PlayCircle = icon(PhPlayCircle, "PlayCircle");
export const Plus = icon(PhPlus, "Plus");
export const Presentation = icon(PhPresentation, "Presentation");
export const Printer = icon(PhPrinter, "Printer");
export const Receipt = icon(PhReceipt, "Receipt");
export const RefreshCw = icon(PhArrowsClockwise, "RefreshCw");
export const Rocket = icon(PhRocket, "Rocket");
export const RotateCcw = icon(PhArrowCounterClockwise, "RotateCcw");
export const Save = icon(PhFloppyDisk, "Save");
export const ScrollText = icon(PhScroll, "ScrollText");
export const Search = icon(PhMagnifyingGlass, "Search");
export const SearchX = icon(PhBinoculars, "SearchX");
export const Send = icon(PhPaperPlaneTilt, "Send");
export const Settings = icon(PhGear, "Settings");
export const Share2 = icon(PhShareNetwork, "Share2");
export const SlidersHorizontal = icon(PhSlidersHorizontal, "SlidersHorizontal");
export const Square = icon(PhSquare, "Square");
export const Sun = icon(PhSun, "Sun");
export const Trash2 = icon(PhTrash, "Trash2");
export const TrendingDown = icon(PhTrendDown, "TrendingDown");
export const TriangleAlert = icon(PhWarning, "TriangleAlert");
export const Undo2 = icon(PhArrowUUpLeft, "Undo2");
export const Upload = icon(PhUploadSimple, "Upload");
export const User = icon(PhUser, "User");
export const UserPlus = icon(PhUserPlus, "UserPlus");
export const UserRound = icon(PhUserCircle, "UserRound");
export const UserRoundPlus = icon(PhUserCirclePlus, "UserRoundPlus");
export const UserRoundX = icon(PhUserCircleMinus, "UserRoundX");
export const Users = icon(PhUsers, "Users");
export const UsersRound = icon(PhUsersThree, "UsersRound");
export const Wallet = icon(PhWallet, "Wallet");
export const Wrench = icon(PhWrench, "Wrench");
export const X = icon(PhX, "X");
export const XCircle = icon(PhXCircle, "XCircle");

// Icons the handoff's new screens use.
export const ArrowsOutCardinalIcon = icon(PhArrowsOutCardinal, "ArrowsOutCardinalIcon");
export const BroadcastIcon = icon(PhBroadcast, "BroadcastIcon");
export const ChalkboardSimpleIcon = icon(PhChalkboardSimple, "ChalkboardSimpleIcon");
export const ChatTeardropTextIcon = icon(PhChatTeardropText, "ChatTeardropTextIcon");
export const CircleHalfIcon = icon(PhCircleHalf, "CircleHalfIcon");
export const CompassIcon = icon(PhCompass, "CompassIcon");
export const CornersInIcon = icon(PhCornersIn, "CornersInIcon");
export const CornersOutIcon = icon(PhCornersOut, "CornersOutIcon");
export const CursorIcon = icon(PhCursor, "CursorIcon");
export const DoorOpenIcon = icon(PhDoorOpen, "DoorOpenIcon");
export const EraserIcon = icon(PhEraser, "EraserIcon");
export const HashIcon = icon(PhHash, "HashIcon");
export const HashStraightIcon = icon(PhHashStraight, "HashStraightIcon");
export const LineSegmentIcon = icon(PhLineSegment, "LineSegmentIcon");
export const NoteIcon = icon(PhNote, "NoteIcon");
export const NotePencilIcon = icon(PhNotePencil, "NotePencilIcon");
export const PaperclipIcon = icon(PhPaperclip, "PaperclipIcon");
export const PencilSimpleLineIcon = icon(PhPencilSimpleLine, "PencilSimpleLineIcon");
export const QuestionIcon = icon(PhQuestion, "QuestionIcon");
export const RectangleIcon = icon(PhRectangle, "RectangleIcon");
export const ShapesIcon = icon(PhShapes, "ShapesIcon");
export const SmileyIcon = icon(PhSmiley, "SmileyIcon");
export const TextTIcon = icon(PhTextT, "TextTIcon");
export const UsersFourIcon = icon(PhUsersFour, "UsersFourIcon");
export const FunnelIcon = icon(PhFunnel, "FunnelIcon");
