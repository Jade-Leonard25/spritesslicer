export interface ToolPage {
	slug: string;
	name: string;
	title: string;
	description: string;
	tagline: string;
	intro: string;
	workspace: string;
	workflow: string[];
	faq: { question: string; answer: string }[];
}

export const tools: ToolPage[] = [
	{
		slug: 'sprite-slicer',
		name: 'Sprite Slicer',
		title: 'Sprite Sheet Slicer Online | FrameSlice',
		description:
			'Split sprite sheets into game-ready frames with an online sprite slicer. Set rows and columns, adjust guides, preview cuts, and export PNG or JPG.',
		tagline: 'Turn one sprite sheet into a set of ready-to-use frames.',
		intro:
			'Import a sprite sheet, set its row and column grid, then check every cut before you export. FrameSlice keeps your image workflow in the browser so your files stay local.',
		workspace: 'slicer',
		workflow: [
			'Open a sprite sheet and set the number of rows and columns.',
			'Adjust slicing guides and review the cut previews.',
			'Export individual slices as PNG or JPG files.',
		],
		faq: [
			{
				question: 'Can I preview slices before exporting?',
				answer: 'Yes. Adjust the guides and review the cut previews before exporting your sprite sheet frames.',
			},
			{
				question: 'Which image formats can I export?',
				answer: 'Export your slices as PNG or JPG files.',
			},
			{
				question: 'Are my sprite sheet files uploaded?',
				answer: 'FrameSlice processes your image in the browser. Your art files stay local to your device.',
			},
		],
	},
	{
		slug: 'sprite-creator',
		name: 'Sprite Creator',
		title: 'Online Pixel Art & Sprite Creator | FrameSlice',
		description:
			'Draw pixel art in a 32×32 or custom-size sprite canvas. Use mirror tools, a color palette, and transparent PNG export with FrameSlice.',
		tagline: 'Make crisp pixel art one deliberate pixel at a time.',
		intro:
			'Start with a 32×32 canvas or choose custom dimensions. Draw and refine a sprite with focused pixel tools, then export a transparent PNG for your game.',
		workspace: 'sprite',
		workflow: [
			'Choose the 32×32 canvas or set custom sprite dimensions.',
			'Draw with pencil, eraser, fill, or eyedropper and choose colors from the palette.',
			'Mirror artwork horizontally or vertically, then export a transparent PNG.',
		],
		faq: [
			{
				question: 'Can I use a custom canvas size?',
				answer: 'Yes. Start with the 32×32 preset or choose custom pixel dimensions for your sprite.',
			},
			{
				question: 'Does the sprite export keep transparency?',
				answer: 'Yes. Sprite Creator exports your artwork as a transparent PNG.',
			},
			{
				question: 'Do my drawings leave my device?',
				answer: 'Your artwork is created and exported in the browser; files stay local to your device.',
			},
		],
	},
	{
		slug: 'sprite-animator',
		name: 'Sprite Animator',
		title: 'Sprite Animator & Spritesheet Maker | FrameSlice',
		description:
			'Preview frame-by-frame sprite animations, set each frame duration in milliseconds, and export a spritesheet with the FrameSlice sprite animator.',
		tagline: 'Shape a frame sequence into a playable animation.',
		intro:
			'Arrange sprite frames, tune their timing, and play the sequence to check its motion. When it feels right, export the animation as a spritesheet.',
		workspace: 'animation',
		workflow: [
			'Bring sliced sprites into the animation workspace as frames.',
			'Set each frame duration in milliseconds and use the play controls to preview.',
			'Export the finished sequence as a spritesheet.',
		],
		faq: [
			{
				question: 'Can each animation frame have its own timing?',
				answer: 'Yes. Set a frame duration in milliseconds for each frame in the sequence.',
			},
			{
				question: 'Can I preview the animation before exporting?',
				answer: 'Yes. Use the play controls to preview the frame-by-frame animation.',
			},
			{
				question: 'What does the animator export?',
				answer: 'Export your animation frames together as a spritesheet.',
			},
		],
	},
	{
		slug: 'map-creator',
		name: 'Map Creator',
		title: '2D Tilemap & Map Creator Online | FrameSlice',
		description:
			'Build top-down 2D tilemaps on a 30×20 grid with 32×32 tiles. Import a tile atlas, paint layers, and export a map image as PNG.',
		tagline: 'Lay out a top-down game world tile by tile.',
		intro:
			'Compose a map on a 30×20 grid with 32×32 tiles by default. Import a tile atlas, paint on named layers such as Ground, and export a PNG preview.',
		workspace: 'map',
		workflow: [
			'Start with the default 30×20 map and 32×32 tile size.',
			'Import a tile atlas, select tiles, and paint with pencil, eraser, fill, or eyedropper.',
			'Organize artwork into layers such as Ground, toggle the grid, and export as PNG.',
		],
		faq: [
			{
				question: 'What are the default map dimensions?',
				answer: 'Map Creator starts with a 30×20 top-down tile grid and 32×32 tiles.',
			},
			{
				question: 'Can I use my own tile atlas?',
				answer: 'Yes. Import a tile atlas, then select tiles to paint on map layers.',
			},
			{
				question: 'Can I export a map as an image?',
				answer: 'Yes. Export your map as a PNG image.',
			},
		],
	},
	{
		slug: 'background-remover',
		name: 'Background Remover',
		title: 'Pixel Art Background Remover Online | FrameSlice',
		description:
			'Remove flat-color or edge-connected image backgrounds with adjustable tolerance, alpha cutoff, and dark fringe trimming. Export transparent PNG.',
		tagline: 'Clean up an image background and keep the edges tidy.',
		intro:
			'Remove a flat background color or target only background connected to the image edges. Tune the tolerance and alpha cutoff, trim dark edge fringe, and export transparent artwork.',
		workspace: 'background',
		workflow: [
			'Open an image and choose flat-color or edge-connected background removal.',
			'Adjust tolerance and alpha cutoff to refine the transparent edge.',
			'Trim dark fringe around edges when needed and export a transparent PNG.',
		],
		faq: [
			{
				question: 'What is edge-connected background removal?',
				answer: 'It removes background-colored pixels connected to the image edges, helping preserve matching colors inside the artwork.',
			},
			{
				question: 'Can I adjust the cutout edge?',
				answer: 'Yes. Adjust tolerance and alpha cutoff, and use dark edge fringe trimming when needed.',
			},
			{
				question: 'How do I save the result with transparency?',
				answer: 'Export the processed image as a transparent PNG.',
			},
		],
	},
	{
		slug: '2d-game-engine',
		name: '2D Game Engine',
		title: 'Browser-Based 2D Game Engine & Scene Editor | FrameSlice',
		description:
			'Explore a Godot-inspired 2D game engine workspace with a scene node tree, res:// file browser, inspector, debug docks, and play mode.',
		tagline: 'Arrange a 2D scene with a familiar game-editor workflow.',
		intro:
			'FrameSlice’s Godot-inspired 2D scene and UI editor brings a node tree, project files, inspector, engine settings, and debug panels together in one workspace.',
		workspace: 'game-engine',
		workflow: [
			'Organize scene objects in the node tree and browse project assets under res://.',
			'Select nodes to inspect properties and adjust engine settings.',
			'Use output, debugger, and audio docks, then enter play mode to preview or stop the scene.',
		],
		faq: [
			{
				question: 'What is included in the 2D game engine workspace?',
				answer: 'It includes a Godot-inspired scene and UI editor with a node tree, res:// file browser, inspector, engine settings, output, debugger, and audio docks.',
			},
			{
				question: 'Can I test a scene in the editor?',
				answer: 'Yes. Use play mode to preview the scene and stop mode to return to editing.',
			},
			{
				question: 'Is FrameSlice a drop-in replacement for Godot?',
				answer: 'No. The workspace is inspired by familiar 2D game-editor workflows; it is not presented as the Godot engine.',
			},
		],
	},
];
