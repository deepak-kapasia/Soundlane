import { Link } from "react-router-dom";
import { ListMusic, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { usePlayerStore } from "@/stores/usePlayerStore";
import { useChatStore } from "@/stores/useChatStore";
import { formatTime } from "@/lib/time";

export function PlaybackControls() {
	const { queue, index, playing, toggle, move, shuffle, repeat } = usePlayerStore();
	const song = queue[index];
	const sharing = useChatStore((s) => s.sharing);
	const socket = useChatStore((s) => s.socket);
	const audio = useRef<HTMLAudioElement>(null);
	const [time, setTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [volume, setVolume] = useState(0.72);
	const [muted, setMuted] = useState(false);

	useEffect(() => {
		if (!socket) return;
		const publish = () => {
			if (socket.connected)
				socket.emit("update_activity", {
					activity: sharing && playing && song ? "Playing " + song.title + " by " + song.artist : "Idle",
				});
		};
		publish();
		socket.on("connect", publish);
		return () => {
			socket.off("connect", publish);
		};
	}, [song, playing, socket, sharing]);

	useEffect(() => {
		setTime(0);
		setDuration(0);
	}, [song]);
	useEffect(() => {
		if (audio.current) audio.current.volume = volume;
	}, [song, volume]);
	useEffect(() => {
		const el = audio.current;
		if (!el || !song) return;
		let active = true;
		if (playing) {
			el.play().catch(() => {
				if (active) {
					usePlayerStore.setState({ playing: false });
					toast.error("Couldn’t play this track. Try another.", { id: "playback" });
				}
			});
		} else el.pause();
		return () => {
			active = false;
		};
	}, [song, playing]);

	const max = duration || song?.duration || 1;
	return (
		<footer className="player">
			<audio
				key={song?._id}
				ref={audio}
				src={song?.audioUrl}
				preload="metadata"
				muted={muted}
				loop={queue.length === 1 && repeat}
				onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
				onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
				onEnded={() => move(1)}
			/>
			<div className="now">
				{song && <img src={song.imageUrl} alt="" />}
				<div>
					<b>{song?.title || "Choose a track"}</b>
					<small>{song?.artist}</small>
				</div>
			</div>
			<div className="transport">
				<div className="controls">
					<button aria-label="Shuffle queue" disabled={queue.length < 2} onClick={shuffle}>
						<Shuffle />
					</button>
					<button
						aria-label="Previous track"
						disabled={!song || (index === 0 && !repeat)}
						onClick={() => move(-1)}
					>
						<SkipBack fill="currentColor" />
					</button>
					<button aria-label={playing ? "Pause" : "Play"} className="mainplay" disabled={!song} onClick={toggle}>
						{playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
					</button>
					<button
						aria-label="Next track"
						disabled={!song || (index === queue.length - 1 && !repeat)}
						onClick={() => move(1)}
					>
						<SkipForward fill="currentColor" />
					</button>
					<button
						aria-label="Repeat queue"
						aria-pressed={repeat}
						onClick={() => usePlayerStore.setState({ repeat: !repeat })}
					>
						<Repeat />
					</button>
				</div>
				<label className="seek">
					{formatTime(time)}
					<input
						aria-label="Seek"
						type="range"
						min={0}
						max={max}
						step=".1"
						value={Math.min(Number(time.toFixed(1)), max)}
						disabled={!duration}
						onInput={(e) => {
							const position = e.currentTarget.valueAsNumber;
							setTime(position);
							if (audio.current) audio.current.currentTime = position;
						}}
					/>
					{formatTime(song ? max : 0)}
				</label>
			</div>
			<div className="volume">
				<Link to="/queue" aria-label="Open queue">
					<ListMusic />
				</Link>
				<button aria-label={muted ? "Unmute" : "Mute"} onClick={() => setMuted((v) => !v)}>
					{muted ? <VolumeX /> : <Volume2 />}
				</button>
				<input
					aria-label="Volume"
					type="range"
					min="0"
					max="1"
					step=".01"
					value={muted ? 0 : volume}
					onChange={(e) => {
						setMuted(false);
						setVolume(Number(e.target.value));
					}}
				/>
			</div>
		</footer>
	);
}
