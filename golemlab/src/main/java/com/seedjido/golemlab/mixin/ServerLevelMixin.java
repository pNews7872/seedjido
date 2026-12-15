package com.seedjido.golemlab.mixin;

import java.util.function.BooleanSupplier;

import com.seedjido.golemlab.Recorder;

import net.minecraft.server.level.ServerLevel;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ServerLevel.class)
public abstract class ServerLevelMixin {
	@Inject(method = "tick", at = @At("HEAD"))
	private void golemlab$tickHead(BooleanSupplier haveTime, CallbackInfo ci) {
		Recorder.levelTickStart((ServerLevel) (Object) this);
	}

	@Inject(method = "tick", at = @At("TAIL"))
	private void golemlab$tickTail(BooleanSupplier haveTime, CallbackInfo ci) {
		Recorder.levelTickEnd((ServerLevel) (Object) this);
		com.seedjido.golemlab.RaidLab.levelTickEnd((ServerLevel) (Object) this);
	}
}
